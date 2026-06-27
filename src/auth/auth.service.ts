import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigType } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import config from '../config';
import { UsersService } from '../users/services/users.service';
import { User } from '../users/entities/user.entity';
import { RegisterInput } from './dto/register.input';
import { LoginInput } from './dto/login.input';
import { AuthResponse } from './models/auth-response.model';

export interface GoogleProfile {
  googleId: string;
  email: string;
  firstname: string;
  lastname: string;
  picture: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,
    private readonly jwtService: JwtService,
    readonly usersService: UsersService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ─── Registro local ──────────────────────────────────────────────────────────

  async register(input: RegisterInput): Promise<AuthResponse> {
    const existing = await this.usersService.findByEmail(input.email);
    if (existing) {
      throw new ConflictException('El email ya está registrado');
    }

    const hashedPassword = await bcrypt.hash(input.password, 12);

    const user = this.userRepo.create({
      firstname: input.firstname,
      lastname: input.lastname,
      email: input.email,
      password: hashedPassword,
      phone: input.phone || null,
      authProvider: 'local',
    });

    const saved = await this.userRepo.save(user);

    return {
      accessToken: this.generateAccessToken(saved),
      user: saved,
    };
  }

  // ─── Login local ─────────────────────────────────────────────────────────────

  async login(input: LoginInput): Promise<AuthResponse> {
    const user = await this.usersService.findByEmail(input.email);
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!user.password) {
      throw new UnauthorizedException(
        'Esta cuenta fue registrada con Google. Usa el inicio de sesión con Google.',
      );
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

  // ─── Login con Google (recibe perfil de Passport) ─────────────────────────────

  async googleLogin(profile: GoogleProfile): Promise<AuthResponse> {
    // Buscar usuario existente por googleId o email
    let user = await this.userRepo.findOne({
      where: [
        { googleId: profile.googleId },
        { email: profile.email },
      ],
    });

    if (user) {
      // Vincular Google si el usuario existía solo con login local
      if (!user.googleId) {
        user.googleId = profile.googleId;
        if (profile.picture && !user.pictureProfile) {
          user.pictureProfile = profile.picture;
        }
        user = await this.userRepo.save(user);
      }
    } else {
      // Crear nuevo usuario con Google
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
      });
      user = await this.userRepo.save(user);
    }

    return {
      accessToken: this.generateAccessToken(user),
      user,
    };
  }

  // ─── Refresh Token ────────────────────────────────────────────────────────────

  async refreshTokens(refreshToken: string): Promise<AuthResponse> {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.jwt.refreshSecret,
      });

      const user = await this.userRepo.findOne({ where: { id: payload.sub } });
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

  // ─── Generadores de tokens ────────────────────────────────────────────────────

  generateAccessToken(user: User): string {
    return this.jwtService.sign(
      { sub: Number(user.id), uuid: user.uuid, email: user.email },
      {
        secret: this.configService.jwt.secret,
        expiresIn: this.configService.jwt.accessExpiration as any,
      },
    );
  }

  generateRefreshToken(user: User): string {
    return this.jwtService.sign(
      { sub: Number(user.id), uuid: user.uuid },
      {
        secret: this.configService.jwt.refreshSecret,
        expiresIn: this.configService.jwt.refreshExpiration as any,
      },
    );
  }
}
