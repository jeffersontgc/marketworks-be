import { Injectable, Inject, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigType } from '@nestjs/config';

import config from '../../config';
import { BanStatus, UserRole } from '../../utils/enums';
import { UsersService } from '../../users/services/users.service';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface ValidatedUser {
  uuid: string;
  email: string;
  role: UserRole | null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.jwt.secret,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.usersService.findByUuid(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    if (user.deletedAt) {
      throw new UnauthorizedException('Usuario eliminado');
    }

    if (user.banType !== BanStatus.ACTIVE) {
      throw new UnauthorizedException('Usuario suspendido');
    }

    return {
      uuid: user.uuid,
      email: user.email,
      role: user.role?.value ?? null,
    };
  }
}
