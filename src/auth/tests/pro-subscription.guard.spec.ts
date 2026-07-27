import { GqlExecutionContext } from '@nestjs/graphql';
import {
  ForbiddenException,
  UnauthorizedException,
  ExecutionContext,
} from '@nestjs/common';

import { ProSubscriptionGuard } from '../guards/pro-subscription.guard';

const mockDataSource = { query: jest.fn() };

/** Simula el contexto GraphQL con un usuario autenticado y args dados. */
const gqlCtx = (
  user: { uuid: string } | undefined,
  args: Record<string, unknown> = {},
) => {
  jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
    getContext: () => ({ req: { user } }),
    getArgs: () => args,
  } as unknown as GqlExecutionContext);
  return {} as ExecutionContext;
};

describe('ProSubscriptionGuard (llave de servidor del plan Pro)', () => {
  let guard: ProSubscriptionGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new ProSubscriptionGuard(mockDataSource as never);
  });

  it('rechaza si no hay usuario autenticado', async () => {
    await expect(guard.canActivate(gqlCtx(undefined))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza si consulta datos de OTRO profesional', async () => {
    await expect(
      guard.canActivate(
        gqlCtx({ uuid: 'yo' }, { professionalUuid: 'otro-uuid' }),
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(mockDataSource.query).not.toHaveBeenCalled();
  });

  it('rechaza a un usuario FREE aunque consulte sus propios datos', async () => {
    mockDataSource.query.mockResolvedValue([]); // sin suscripción activa

    await expect(
      guard.canActivate(gqlCtx({ uuid: 'yo' }, { professionalUuid: 'yo' })),
    ).rejects.toThrow('Esta función está disponible solo con el plan Pro.');
  });

  it('permite a un PRO consultar sus propios datos', async () => {
    mockDataSource.query.mockResolvedValue([{ c: '1' }]); // suscripción activa

    await expect(
      guard.canActivate(gqlCtx({ uuid: 'yo' }, { professionalUuid: 'yo' })),
    ).resolves.toBe(true);
  });

  it('con serviceUuid: rechaza si el servicio NO es suyo', async () => {
    mockDataSource.query.mockResolvedValueOnce([]); // ownership: no es dueño

    await expect(
      guard.canActivate(gqlCtx({ uuid: 'yo' }, { serviceUuid: 'svc-ajeno' })),
    ).rejects.toThrow('Solo puede consultar sus propios datos.');
  });

  it('con serviceUuid propio y suscripción activa: permite', async () => {
    mockDataSource.query
      .mockResolvedValueOnce([{ c: '1' }]) // ownership ok
      .mockResolvedValueOnce([{ c: '1' }]); // suscripción activa

    await expect(
      guard.canActivate(gqlCtx({ uuid: 'yo' }, { serviceUuid: 'svc-mio' })),
    ).resolves.toBe(true);
  });
});
