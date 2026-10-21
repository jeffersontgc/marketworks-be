import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { JwtService } from '@nestjs/jwt';
import { ConfigType } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { StringValue } from 'ms';

import config from '../config';

import { UsersService } from '../users/services/users.service';
import { User } from '../users/entities/user.entity';
import { UserAddress } from '../users/entities/user-address.entity';

import { Role } from '../roles/entities/role.entity';

import { Response } from 'express';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';
import { AuthResponse } from './models/auth-response.model';
import { SuccessResponse } from '../utils/models/success';
import { UserRole } from '../utils/enums';

/** Nombre de la cookie httpOnly que guarda el refresh token. */
const REFRESH_COOKIE = 'mw_refresh_token';

export interface GoogleProfile {
  googleId: string;
  email: string;
  firstname: string;
  lastname: string;
  picture: string | null;
}

interface RefreshTokenPayload {
  sub: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,

    private readonly jwtService: JwtService,

    public readonly usersService: UsersService,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,

    @InjectRepository(UserAddress)
    private readonly addressRepo: Repository<UserAddress>,
  ) {}

  // ────────────────────────────────────────────────────────────────────────────
  // Login local
  // ────────────────────────────────────────────────────────────────────────────

  async login(input: LoginInput): Promise<AuthResponse> {
    const user = await this.usersService.findByEmail(input.email);

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!user.password) {
      throw new UnauthorizedException('Esta cuenta fue registrada con Google.');
    }

    const isPasswordValid = await bcrypt.compare(input.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return {
      accessToken: this.generateAccessToken(user),
      user,
    };
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Login Google
  // ────────────────────────────────────────────────────────────────────────────

  async googleLogin(profile: GoogleProfile): Promise<AuthResponse> {
    let user = await this.userRepo.findOne({
      where: [
        {
          googleId: profile.googleId,
        },
        {
          email: profile.email,
        },
      ],
      relations: {
        role: true,
      },
    });

    if (user) {
      if (!user.googleId) {
        user.googleId = profile.googleId;

        if (profile.picture && !user.pictureProfile) {
          user.pictureProfile = profile.picture;
        }

        await this.userRepo.save(user);
      }
    } else {
      const role = await this.getClientRole();

      user = this.userRepo.create({
        email: profile.email,
        firstname: profile.firstname,
        lastname: profile.lastname,
        googleId: profile.googleId,
        authProvider: 'google',
        pictureProfile: profile.picture,
        isVerified: true,
        password: null,
        phone: null,
        role,
      });

      user = await this.userRepo.save(user);

      // Aseguramos la relación
      user.role = role;
    }

    return {
      accessToken: this.generateAccessToken(user),
      user,
    };
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Google (móvil): verifica el idToken de expo-auth-session y reutiliza googleLogin
  // ────────────────────────────────────────────────────────────────────────────
  async loginWithGoogle(idToken: string): Promise<AuthResponse> {
    const tokenInfoResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!tokenInfoResponse.ok) {
      throw new UnauthorizedException('Token de Google inválido.');
    }
    const tokenPayload = (await tokenInfoResponse.json()) as {
      aud?: string;
      sub?: string;
      email?: string;
      given_name?: string;
      family_name?: string;
      name?: string;
      picture?: string;
    };
    // Auds permitidas: el client id del backend + los del app (env, separados por coma).
    const allowedAudiences = [
      this.configService.google.clientId,
      ...(process.env.GOOGLE_ALLOWED_AUDS || '')
        .split(',')
        .map((audience) => audience.trim())
        .filter(Boolean),
    ].filter(Boolean);
    if (!tokenPayload.aud || !allowedAudiences.includes(tokenPayload.aud)) {
      throw new UnauthorizedException('Audiencia de Google no permitida.');
    }
    if (!tokenPayload.sub || !tokenPayload.email) {
      throw new UnauthorizedException('El token de Google no trae datos.');
    }
    return this.googleLogin({
      googleId: tokenPayload.sub,
      email: tokenPayload.email,
      firstname: tokenPayload.given_name || tokenPayload.name || '',
      lastname: tokenPayload.family_name || '',
      picture: tokenPayload.picture || null,
    });
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Restablecimiento de contraseña por código (email vía Resend)
  // ────────────────────────────────────────────────────────────────────────────
  async requestPasswordReset(email: string): Promise<SuccessResponse> {
    const user = await this.usersService.findByEmail(email);
    // Solo cuentas locales (con contraseña). No revelamos si el correo existe.
    if (user && user.password) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      user.passwordResetCode = await bcrypt.hash(code, 10);
      user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);
      await this.userRepo.save(user);
      await this.sendResetEmail(user.email, code, user.firstname);
    }
    return {
      status: 'ok',
      message: 'Si el correo existe, enviamos un código.',
    };
  }

  async resetPassword(
    email: string,
    code: string,
    newPassword: string,
  ): Promise<SuccessResponse> {
    const user = await this.usersService.findByEmail(email);
    if (!user || !user.passwordResetCode || !user.passwordResetExpires) {
      throw new BadRequestException('Código inválido o expirado.');
    }
    if (user.passwordResetExpires.getTime() < Date.now()) {
      throw new BadRequestException('El código expiró. Solicite uno nuevo.');
    }
    const valid = await bcrypt.compare(code, user.passwordResetCode);
    if (!valid) {
      throw new BadRequestException('Código incorrecto.');
    }
    user.password = await bcrypt.hash(newPassword, 12);
    user.passwordResetCode = null;
    user.passwordResetExpires = null;
    await this.userRepo.save(user);
    return { status: 'ok', message: 'Contraseña actualizada.' };
  }

  private async sendResetEmail(
    to: string,
    code: string,
    name?: string,
  ): Promise<void> {
    const apiKey = process.env.RESEND_API_KEY;
    const from =
      process.env.RESEND_FROM || 'MarketWorks <onboarding@resend.dev>';
    if (!apiKey) return;

    const greetingName = name ? ` ${name}` : '';
    const text = [
      `Hola${greetingName},`,
      '',
      'Recibimos una solicitud para restablecer la contraseña de su cuenta de MarketWorks.',
      `Su código de verificación es: ${code}`,
      'El código vence en 15 minutos.',
      '',
      'Si no solicitó este cambio, ignore este correo; su contraseña seguirá siendo la misma.',
      '',
      '— Equipo de MarketWorks',
    ].join('\n');

    const html = this.buildResetEmailHtml(code, greetingName);

    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        subject: `Su código de verificación: ${code}`,
        html,
        text,
      }),
    });
  }

  /** Template HTML del correo de restablecimiento (tabla + estilos inline). */
  private buildResetEmailHtml(code: string, greetingName: string): string {
    const year = new Date().getFullYear();
    return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>Código de verificación</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f2f7;">
    <!-- preheader (oculto) -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
      Su código para restablecer la contraseña vence en 15 minutos.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f2f7;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:480px;max-width:100%;background-color:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 6px 24px rgba(30,27,46,0.08);">
            <!-- Header -->
            <tr>
              <td align="center" style="background-color:#1e1b2e;padding:36px 24px 28px;">
                <div style="font-size:26px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">
                  Market<span style="color:#ff6a4c;">Works</span>
                </div>
                <div style="margin-top:6px;font-size:13px;color:rgba(255,255,255,0.65);">
                  Servicios profesionales de confianza
                </div>
              </td>
            </tr>
            <!-- Body -->
            <tr>
              <td style="padding:32px 32px 8px;">
                <p style="margin:0 0 4px;font-size:18px;font-weight:700;color:#1e1b2e;">
                  Hola${greetingName},
                </p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b4761;">
                  Recibimos una solicitud para restablecer la contraseña de su cuenta.
                  Use el siguiente código de verificación para continuar:
                </p>
              </td>
            </tr>
            <!-- Código -->
            <tr>
              <td align="center" style="padding:0 32px;">
                <div style="display:inline-block;background-color:#fff3ef;border:1px solid #ffd6c9;border-radius:14px;padding:18px 28px;">
                  <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#f2552f;font-family:'Courier New',monospace;">
                    ${code}
                  </span>
                </div>
                <p style="margin:14px 0 0;font-size:13px;color:#8a8699;">
                  Este código vence en <strong style="color:#1e1b2e;">15 minutos</strong>.
                </p>
              </td>
            </tr>
            <!-- Nota de seguridad -->
            <tr>
              <td style="padding:28px 32px 0;">
                <div style="border-top:1px solid #eceaf1;padding-top:20px;">
                  <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8699;">
                    Si usted no solicitó este cambio, puede ignorar este correo con tranquilidad; su contraseña seguirá siendo la misma. Por su seguridad, nunca comparta este código con nadie.
                  </p>
                </div>
              </td>
            </tr>
            <!-- Footer -->
            <tr>
              <td align="center" style="padding:28px 32px 32px;">
                <p style="margin:0;font-size:12px;color:#b3b0bf;">
                  © ${year} MarketWorks · Nicaragua
                </p>
                <p style="margin:4px 0 0;font-size:12px;color:#b3b0bf;">
                  Este es un correo automático, por favor no responda.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Refresh Token
  // ────────────────────────────────────────────────────────────────────────────

  async refreshTokens(refreshToken: string): Promise<AuthResponse> {
    try {
      const payload = this.jwtService.verify<RefreshTokenPayload>(
        refreshToken,
        {
          secret: this.configService.jwt.refreshSecret,
        },
      );

      const user = await this.userRepo.findOne({
        where: {
          uuid: payload.sub,
        },
        relations: {
          role: true,
          city: true,
          municipality: true,
        },
      });

      if (!user) {
        throw new UnauthorizedException('Usuario no encontrado');
      }

      return {
        accessToken: this.generateAccessToken(user),
        user,
      };
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Tokens
  // ────────────────────────────────────────────────────────────────────────────

  generateAccessToken(user: User): string {
    return this.jwtService.sign(
      {
        sub: user.uuid,
        email: user.email,
        role: user.role.value,
      },
      {
        secret: this.configService.jwt.secret,
        expiresIn: this.configService.jwt.accessExpiration as StringValue,
      },
    );
  }

  generateRefreshToken(user: User): string {
    return this.jwtService.sign(
      {
        sub: user.uuid,
      },
      {
        secret: this.configService.jwt.refreshSecret,
        expiresIn: this.configService.jwt.refreshExpiration as StringValue,
      },
    );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Registro por rol explícito
  // ────────────────────────────────────────────────────────────────────────────

  async registerClient(input: RegisterInput): Promise<AuthResponse> {
    this.logger.log(`registerClient: intento email=${input.email}`);
    const existing = await this.usersService.findByEmail(input.email);

    if (existing) {
      this.logger.warn(`registerClient: email ya registrado (${input.email})`);
      throw new GraphQLError('El email ya está registrado', {
        extensions: { code: 'CONFLICT' },
      });
    }

    const hashedPassword = await bcrypt.hash(input.password, 12);
    const role = await this.getClientRole();

    const user = this.userRepo.create({
      firstname: input.firstname,
      lastname: input.lastname,
      email: input.email,
      password: hashedPassword,
      phone: input.phone || null,
      authProvider: 'local',
      role,
    });

    const saved = await this.userRepo.save(user);
    saved.role = role;

    // Ciudad, municipio y ubicación precisa (los 3 obligatorios al registrarse).
    await this.usersService.updateMyProfile(saved.uuid, {
      cityUuid: input.cityUuid,
      municipalityUuid: input.municipalityUuid,
      location: input.location,
    });

    // El cliente arranca con 1 dirección (su ubicación precisa) marcada como default.
    await this.addressRepo.save(
      this.addressRepo.create({
        userId: saved.id,
        label: 'Mi ubicación',
        latitude: input.location.latitude,
        longitude: input.location.longitude,
        isDefault: true,
      }),
    );

    this.logger.log(
      `registerClient: OK id=${saved.id} uuid=${saved.uuid} email=${saved.email}`,
    );

    return {
      accessToken: this.generateAccessToken(saved),
      user: saved,
    };
  }

  async registerProfessional(input: RegisterInput): Promise<AuthResponse> {
    this.logger.log(`registerProfessional: intento email=${input.email}`);
    const existing = await this.usersService.findByEmail(input.email);

    if (existing) {
      this.logger.warn(
        `registerProfessional: email ya registrado (${input.email})`,
      );
      throw new GraphQLError('El email ya está registrado', {
        extensions: { code: 'CONFLICT' },
      });
    }

    const hashedPassword = await bcrypt.hash(input.password, 12);
    const role = await this.getProfessionalRole();

    const user = this.userRepo.create({
      firstname: input.firstname,
      lastname: input.lastname,
      email: input.email,
      password: hashedPassword,
      phone: input.phone || null,
      authProvider: 'local',
      // El profesional guarda su ubicación precisa directamente en su perfil.
      latitude: input.location.latitude,
      longitude: input.location.longitude,
      role,
    });

    const saved = await this.userRepo.save(user);
    saved.role = role;

    // Ciudad + municipio (obligatorios) y perfil inicial opcional del profesional.
    await this.usersService.updateMyProfile(saved.uuid, {
      cityUuid: input.cityUuid,
      municipalityUuid: input.municipalityUuid,
      workTypeUuid: input.workTypeUuid,
      languages: input.languages,
      isBilingual: input.isBilingual,
      handlesEmergencies: input.handlesEmergencies,
    });

    this.logger.log(
      `registerProfessional: OK id=${saved.id} uuid=${saved.uuid} email=${saved.email} work=${input.workTypeUuid ?? '-'}`,
    );

    return {
      accessToken: this.generateAccessToken(saved),
      user: saved,
    };
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Roles
  // ────────────────────────────────────────────────────────────────────────────

  private async getClientRole(): Promise<Role> {
    const role = await this.roleRepo.findOne({
      where: {
        value: UserRole.CLIENT,
      },
    });

    if (!role) {
      throw new UnauthorizedException('Rol CLIENT no encontrado');
    }

    return role;
  }

  private async getProfessionalRole(): Promise<Role> {
    const role = await this.roleRepo.findOne({
      where: {
        value: UserRole.PROFESSIONAL,
      },
    });

    if (!role) {
      throw new UnauthorizedException('Rol PROFESSIONAL no encontrado');
    }

    return role;
  }

  // ────────────────────────────────────────────────────────────────────────────
  // Logout
  // ────────────────────────────────────────────────────────────────────────────

  /**
   * Cierra la sesión del usuario. Los access tokens son stateless (JWT), así que
   * basta con limpiar la cookie httpOnly del refresh token para invalidar la
   * renovación de sesión.
   */
  logout(res: Response): SuccessResponse {
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return { status: 'ok', message: 'Sesión cerrada correctamente' };
  }
}
