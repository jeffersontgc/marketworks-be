import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigType } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import config from '../config';
import { UsersModule } from '../users/users.module';
import { User } from '../users/entities/user.entity';
import { UserAddress } from '../users/entities/user-address.entity';
import { AuthService } from './auth.service';
import { AuthResolver } from './auth.resolver';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleStrategy } from './strategies/google.strategy';
import { Role } from '../roles/entities/role.entity';
import { UpdateTokensInterceptor } from './interceptors/update-tokens.interceptor';
import { IsUserAllowed } from './interceptors/is-user-allowed.interceptor';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [config.KEY],
      useFactory: (configService: ConfigType<typeof config>) => ({
        secret: configService.jwt.secret,
        signOptions: { expiresIn: configService.jwt.accessExpiration as any },
      }),
    }),
    UsersModule,
    TypeOrmModule.forFeature([User, Role, UserAddress]),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthResolver, JwtStrategy, GoogleStrategy, UpdateTokensInterceptor, IsUserAllowed],
  exports: [AuthService, JwtModule, UpdateTokensInterceptor, IsUserAllowed],
})
export class AuthModule {}
