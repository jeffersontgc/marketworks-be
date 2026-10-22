import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { UserRole } from '../../utils/enums';
import { ValidatedUser } from '../strategies/jwt.strategy';

export const OWN_USER_ARGS_KEY = 'ownUserArgs';

/**
 * Declara qué argumentos de la operación identifican AL USUARIO que la hace
 * (p. ej. `'userUuid'`, `'input.senderUuid'`). `OwnUserArgsGuard` exige que
 * coincidan con el usuario del token. Se declara por operación porque el
 * mismo nombre no siempre es "yo" (en `toggleProfessionalFavorite`,
 * `professionalUuid` es el profesional que se guarda, no quien guarda).
 */
export const OwnUserArgs = (...argPaths: string[]) =>
  SetMetadata(OWN_USER_ARGS_KEY, argPaths);

const readArg = (args: Record<string, unknown>, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === 'object'
          ? (value as Record<string, unknown>)[key]
          : undefined,
      args,
    );

/**
 * Nadie actúa en nombre de otro: los argumentos marcados con `@OwnUserArgs`
 * deben ser el uuid del usuario autenticado (un admin puede actuar por
 * cualquiera). Un argumento ausente se acepta: el servicio debe acotarlo al
 * usuario. Usar SIEMPRE detrás de GqlAuthGuard.
 */
@Injectable()
export class OwnUserArgsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const argPaths =
      this.reflector.get<string[] | undefined>(
        OWN_USER_ARGS_KEY,
        context.getHandler(),
      ) ?? [];
    const gqlContext = GqlExecutionContext.create(context);
    const user = gqlContext.getContext().req?.user as ValidatedUser | undefined;
    if (!user?.uuid) throw new UnauthorizedException();
    if (user.role === UserRole.ADMIN) return true;

    const args = gqlContext.getArgs<Record<string, unknown>>();
    for (const path of argPaths) {
      const value = readArg(args, path);
      if (value !== undefined && value !== null && value !== user.uuid) {
        throw new ForbiddenException(
          'No puede realizar esta acción en nombre de otro usuario.',
        );
      }
    }
    return true;
  }
}
