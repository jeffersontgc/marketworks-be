import { Resolver, Mutation, Query, Args, Context } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response, Request } from 'express';

import { AuthService } from './auth.service';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';
import { AuthResponse } from './models/auth-response.model';
import { GqlAuthGuard } from './guards/gql-auth.guard';
import { GqlThrottlerGuard } from './guards/gql-throttler.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { markAsSelfView } from '../users/privacy/user-privacy';
import { SuccessResponse } from '../utils/models/success';
import { JwtPayload, ValidatedUser } from './strategies/jwt.strategy';

const REFRESH_COOKIE = 'mw_refresh_token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
};

@Resolver()
export class AuthResolver {
  constructor(private readonly authService: AuthService) {}

  // ─── Registro ──────────────────────────────────────────────────────────────

  @Mutation(() => AuthResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  async registerClient(
    @Args('input') input: RegisterInput,
    @Context() ctx: { res: Response },
  ): Promise<AuthResponse> {
    const result = await this.authService.registerClient(input);
    this.setRefreshCookie(ctx.res, result.user);
    return this.asSelfView(result);
  }

  @Mutation(() => AuthResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  async registerProfessional(
    @Args('input') input: RegisterInput,
    @Context() ctx: { res: Response },
  ): Promise<AuthResponse> {
    const result = await this.authService.registerProfessional(input);
    this.setRefreshCookie(ctx.res, result.user);
    return this.asSelfView(result);
  }

  // ─── Login local ───────────────────────────────────────────────────────────

  @Mutation(() => AuthResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  async login(
    @Args('input') input: LoginInput,
    @Context() ctx: { res: Response },
  ): Promise<AuthResponse> {
    const result = await this.authService.login(input);
    this.setRefreshCookie(ctx.res, result.user);
    return this.asSelfView(result);
  }

  // ─── Google (móvil: idToken de expo-auth-session) ───────────────────────────

  @Mutation(() => AuthResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  async loginWithGoogle(
    @Args('idToken') idToken: string,
    @Context() ctx: { res: Response },
  ): Promise<AuthResponse> {
    const result = await this.authService.loginWithGoogle(idToken);
    this.setRefreshCookie(ctx.res, result.user);
    return this.asSelfView(result);
  }

  // ─── Restablecer contraseña (código por email) ───────────────────────────────

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  requestPasswordReset(@Args('email') email: string): Promise<SuccessResponse> {
    return this.authService.requestPasswordReset(email);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlThrottlerGuard)
  @Throttle({ auth: {} })
  resetPassword(
    @Args('email') email: string,
    @Args('code') code: string,
    @Args('newPassword') newPassword: string,
  ): Promise<SuccessResponse> {
    return this.authService.resetPassword(email, code, newPassword);
  }

  // ─── Refresh Token ─────────────────────────────────────────────────────────

  @Mutation(() => AuthResponse)
  async refreshToken(
    @Context() ctx: { req: Request; res: Response },
  ): Promise<AuthResponse> {
    const token = ctx.req.cookies?.[REFRESH_COOKIE];
    if (!token) {
      throw new Error('No se encontró el refresh token');
    }
    const result = await this.authService.refreshTokens(token);
    this.setRefreshCookie(ctx.res, result.user);
    return this.asSelfView(result);
  }

  // ─── Logout ────────────────────────────────────────────────────────────────

  @Mutation(() => SuccessResponse)
  async logout(@Context() ctx: { res: Response }): Promise<SuccessResponse> {
    return this.authService.logout(ctx.res);
  }

  // ─── Me (query protegida) ──────────────────────────────────────────────────

  @Query(() => User)
  @UseGuards(GqlAuthGuard)
  async me(@CurrentUser() user: ValidatedUser): Promise<User> {
    return this.authService.usersService.findOne(user.uuid);
  }

  // ─── Helper ────────────────────────────────────────────────────────────────

  /**
   * El usuario devuelto es quien se acaba de autenticar, pero la request aún
   * no trae token: se marca como vista propia para que vea su email, etc.
   */
  private asSelfView(result: AuthResponse): AuthResponse {
    markAsSelfView(result.user);
    return result;
  }

  private setRefreshCookie(res: Response, user: User): void {
    const refreshToken = this.authService.generateRefreshToken(user);
    res.cookie(REFRESH_COOKIE, refreshToken, COOKIE_OPTIONS);
  }
}
