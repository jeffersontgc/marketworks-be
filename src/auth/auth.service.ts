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
    const existing = await this.usersService.findByEmail(input.email);

    if (existing) {
      throw new ConflictException('El email ya está registrado');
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

    return {
      accessToken: this.generateAccessToken(saved),
      user: saved,
    };
  }

  async registerProfessional(input: RegisterInput): Promise<AuthResponse> {
    const existing = await this.usersService.findByEmail(input.email);

    if (existing) {
      throw new ConflictException('El email ya está registrado');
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

    // Perfil inicial opcional (oficio, idiomas, bilingüe, emergencias).
    if (
      input.workTypeUuid ||
      input.languages ||
      input.isBilingual !== undefined ||
      input.handlesEmergencies !== undefined
    ) {
      await this.usersService.updateMyProfile(saved.uuid, {
        workTypeUuid: input.workTypeUuid,
        languages: input.languages,
        isBilingual: input.isBilingual,
        handlesEmergencies: input.handlesEmergencies,
      });
    }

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

