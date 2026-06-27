import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { GoogleAuthGuard } from './guards/google-auth.guard';

interface GoogleProfile {
  googleId: string;
  email: string;
  firstname: string;
  lastname: string;
  picture: string | null;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Redirige al usuario a la pantalla de consentimiento de Google
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleAuth() {
    // El guard redirige automáticamente a Google
  }

  // Google redirige aquí después del consentimiento
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const profile = req.user as GoogleProfile;
    const result = await this.authService.googleLogin(profile);

    // Setear refresh token en cookie httpOnly
    const refreshToken = this.authService.generateRefreshToken(result.user);
    res.cookie('mw_refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
    });

    // Redirigir al frontend con el accessToken como query param
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    res.redirect(`${frontendUrl}/auth/callback?token=${result.accessToken}`);
  }
}
