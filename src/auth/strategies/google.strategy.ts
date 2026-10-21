import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { ConfigType } from '@nestjs/config';
import config from '../../config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,
  ) {
    super({
      clientID: configService.google.clientId || 'placeholder-google-client-id',
      clientSecret: configService.google.clientSecret || 'placeholder-google-client-secret',
      callbackURL: configService.google.callbackUrl || 'http://localhost:3000/auth/google/callback',
      scope: ['email', 'profile'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ) {
    const { id, name, emails, photos } = profile;

    const user = {
      googleId: id,
      email: emails?.[0]?.value ?? '',
      firstname: name?.givenName ?? '',
      lastname: name?.familyName ?? '',
      picture: photos?.[0]?.value ?? null,
    };

    done(null, user);
  }
}
