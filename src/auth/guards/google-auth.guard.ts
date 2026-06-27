import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  handleRequest<TUser = any>(err: any, user: TUser, _info: any, _context: ExecutionContext): TUser {
    if (err || !user) {
      throw err || new Error('Error en la autenticación con Google');
    }
    return user;
  }
}
