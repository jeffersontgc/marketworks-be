import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { UserRole } from '../../utils/enums';
import { ValidatedUser } from '../strategies/jwt.strategy';

/**
 * Solo el super admin (rol ADMIN). Usar SIEMPRE detrás de GqlAuthGuard:
 * @UseGuards(GqlAuthGuard, AdminRoleGuard).
 */
@Injectable()
export class AdminRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const gqlCtx = GqlExecutionContext.create(context);
    const user = gqlCtx.getContext().req?.user as ValidatedUser | undefined;
    if (!user?.uuid) throw new UnauthorizedException();

    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Solo el administrador puede realizar esta acción.',
      );
    }
    return true;
  }
}
