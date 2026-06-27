import { GqlExecutionContext } from '@nestjs/graphql';
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Inject,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { JwtService } from '@nestjs/jwt';
import config from '../../config';
import { ConfigType } from '@nestjs/config';
import { ACTIVE_HOURS_ON_PLATFORM } from '../../utils/constants';

@Injectable()
export class UpdateTokensInterceptor implements NestInterceptor {
  constructor(
    private jwtService: JwtService,
    @Inject(config.KEY) private configService: ConfigType<typeof config>,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const ctx = GqlExecutionContext.create(context);
    const { req } = ctx.getContext();
    if (!req || !req.cookies || (!req.cookies.access_token && !req.cookies.refresh_token)) {
      return next.handle();
    }

    const data = this.jwtService.decode(req.cookies.access_token);

    const expiration = data ? data['exp'] : null;

    if (!expiration) {
      throw new HttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    const date = new Date(expiration * 1000);

    if (date > new Date()) {
      let cookieDomain = this.configService.frontend.url;
      if (cookieDomain.startsWith('http://') || cookieDomain.startsWith('https://')) {
        try {
          cookieDomain = new URL(cookieDomain).hostname;
        } catch {
          cookieDomain = 'localhost';
        }
      }

      req.res.cookie('access_token', req.cookies.access_token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: true,
        domain: cookieDomain,
        expires: new Date(
          Date.now() + 1000 * 60 * 60 * ACTIVE_HOURS_ON_PLATFORM,
        ),
      });

      req.res.cookie('refresh_token', req.cookies.refresh_token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: true,
        domain: cookieDomain,
        expires: new Date(
          Date.now() + 1000 * 60 * 60 * ACTIVE_HOURS_ON_PLATFORM,
        ),
      });

      req.res.cookie('is_logged_in', 'true', {
        httpOnly: false,
        sameSite: 'lax',
        secure: true,
        domain: cookieDomain,
        expires: new Date(
          Date.now() + 1000 * 60 * 60 * ACTIVE_HOURS_ON_PLATFORM,
        ),
      });
    }

    return next.handle();
  }
}
