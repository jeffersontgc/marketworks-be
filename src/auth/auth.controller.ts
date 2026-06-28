import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Throttle, SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';
import { AuthResponse } from './models/auth-response.model';
import { SuccessResponse } from '../utils/models/success';
import { CurrentUserRest } from './decorators/current-user-rest.decorator';
import { ValidatedUser } from './strategies/jwt.strategy';
import { User } from '../users/entities/user.entity';

interface GoogleProfile {
  googleId: string;
  email: string;
  firstname: string;
  lastname: string;
  picture: string | null;
}

const REFRESH_COOKIE = 'mw_refresh_token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
};

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ─── Registro Local ────────────────────────────────────────────────────────
  // Máx 10 intentos de registro por IP cada 15 minutos (Anti-Bot / Anti-Spam)
  @UseGuards(ThrottlerGuard)
  @Throttle({ auth: {} })
  @Post('register')
  @ApiOperation({ summary: 'Registrar un nuevo usuario de forma local' })
  @ApiBody({ type: RegisterInput })
  @ApiResponse({
    status: 201,
    description: 'Usuario registrado con éxito. Retorna los tokens y el usuario.',
    type: AuthResponse,
  })
  @ApiResponse({ status: 400, description: 'Datos de registro inválidos.' })
  @ApiResponse({ status: 409, description: 'El correo electrónico ya está registrado.' })
  async register(
    @Body() input: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.registerClient(input);
    this.setRefreshCookie(res, result.user);
    return result;
  }

  // ─── Login Local ───────────────────────────────────────────────────────────
  // Máx 10 intentos de login por IP cada 15 minutos (Anti-Brute Force)
  @UseGuards(ThrottlerGuard)
  @Throttle({ auth: {} })
  @Post('login')
  @ApiOperation({ summary: 'Iniciar sesión con correo y contraseña' })
  @ApiBody({ type: LoginInput })
  @ApiResponse({
    status: 200,
    description: 'Autenticación exitosa. Retorna el access token y los datos de usuario.',
    type: AuthResponse,
  })
  @ApiResponse({ status: 401, description: 'Credenciales inválidas.' })
  async login(
    @Body() input: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.login(input);
    this.setRefreshCookie(res, result.user);
    return result;
  }

  // ─── Refresh Token ─────────────────────────────────────────────────────────
  // Máx 5 renovaciones de token por IP cada 15 minutos (Anti-token-farming)
  @UseGuards(ThrottlerGuard)
  @Throttle({ strict: {} })
  @Post('refresh-token')
  @ApiOperation({
    summary: 'Renovar el access token usando el refresh token almacenado en la cookie HTTP-only',
  })
  @ApiResponse({
    status: 200,
    description: 'Tokens renovados con éxito.',
    type: AuthResponse,
  })
  @ApiResponse({ status: 401, description: 'Refresh token inválido, expirado o inexistente.' })
  async refreshToken(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) {
      throw new UnauthorizedException('No se encontró el refresh token en las cookies');
    }
    const result = await this.authService.refreshTokens(token);
    this.setRefreshCookie(res, result.user);
    return result;
  }

  // ─── Logout ────────────────────────────────────────────────────────────────
  @Post('logout')
  @ApiOperation({ summary: 'Cerrar sesión del usuario actual' })
  @ApiResponse({
    status: 200,
    description: 'Sesión cerrada correctamente. Limpia la cookie del refresh token.',
    type: SuccessResponse,
  })
  async logout(@Res({ passthrough: true }) res: Response): Promise<SuccessResponse> {
    return this.authService.logout(res);
  }

  // ─── Me (Endpoint Protegido) ──────────────────────────────────────────────
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener información del perfil del usuario autenticado' })
  @ApiResponse({
    status: 200,
    description: 'Retorna los datos detallados del usuario logueado.',
    type: User,
  })
  @ApiResponse({ status: 401, description: 'No autorizado / Token ausente o inválido.' })
  async me(@CurrentUserRest() user: ValidatedUser): Promise<User> {
    return this.authService.usersService.findOne(user.uuid);
  }

  // ─── Google OAuth 2.0 ──────────────────────────────────────────────────────
  // Excluimos el throttle en los callbacks de OAuth (Google los gestiona)
  @SkipThrottle()
  // Redirige al usuario a la pantalla de consentimiento de Google
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({ summary: 'Iniciar proceso de login con Google OAuth 2.0' })
  @ApiResponse({ status: 302, description: 'Redirige automáticamente al portal de autenticación de Google.' })
  googleAuth() {
    // El guard redirige automáticamente a Google
  }

  // Google redirige aquí después del consentimiento
  @SkipThrottle()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({ summary: 'Callback de Google OAuth 2.0' })
  @ApiResponse({
    status: 302,
    description: 'Establece la cookie de sesión mw_refresh_token y redirige al frontend con el access token.',
  })
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const profile = req.user as GoogleProfile;
    const result = await this.authService.googleLogin(profile);

    // Setear refresh token en cookie httpOnly
    this.setRefreshCookie(res, result.user);

    // Redirigir al frontend con el accessToken como query param
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    res.redirect(`${frontendUrl}/auth/callback?token=${result.accessToken}`);
  }

  // ─── Helper ────────────────────────────────────────────────────────────────
  private setRefreshCookie(res: Response, user: User): void {
    const refreshToken = this.authService.generateRefreshToken(user);
    res.cookie(REFRESH_COOKIE, refreshToken, COOKIE_OPTIONS);
  }
}

