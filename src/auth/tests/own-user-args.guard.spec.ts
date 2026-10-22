import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { OwnUserArgsGuard } from '../guards/own-user-args.guard';
import { UserRole } from '../../utils/enums';

const buildContext = (
  user: { uuid: string; role: UserRole } | undefined,
  args: Record<string, unknown>,
) => {
  jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
    getContext: () => ({ req: { user } }),
    getArgs: () => args,
  } as unknown as GqlExecutionContext);
  return { getHandler: () => () => undefined } as unknown as ExecutionContext;
};

describe('OwnUserArgsGuard', () => {
  const reflector = new Reflector();
  const guard = new OwnUserArgsGuard(reflector);
  const client = { uuid: 'client-uuid', role: UserRole.CLIENT };

  beforeEach(() => jest.restoreAllMocks());

  const withArgPaths = (paths: string[]) =>
    jest.spyOn(reflector, 'get').mockReturnValue(paths);

  it('deja pasar cuando el argumento es el propio usuario', () => {
    withArgPaths(['userUuid']);
    expect(
      guard.canActivate(buildContext(client, { userUuid: 'client-uuid' })),
    ).toBe(true);
  });

  it('rechaza actuar en nombre de otro usuario (también dentro de input)', () => {
    withArgPaths(['input.senderUuid']);
    expect(() =>
      guard.canActivate(
        buildContext(client, { input: { senderUuid: 'otro-uuid' } }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('acepta el argumento ausente (el servicio lo acota al usuario)', () => {
    withArgPaths(['userUuid']);
    expect(guard.canActivate(buildContext(client, {}))).toBe(true);
  });

  it('el admin puede actuar por cualquiera', () => {
    withArgPaths(['userUuid']);
    expect(
      guard.canActivate(
        buildContext(
          { uuid: 'admin-uuid', role: UserRole.ADMIN },
          { userUuid: 'otro' },
        ),
      ),
    ).toBe(true);
  });

  it('sin sesión responde no autenticado', () => {
    withArgPaths(['userUuid']);
    expect(() => guard.canActivate(buildContext(undefined, {}))).toThrow(
      UnauthorizedException,
    );
  });
});
