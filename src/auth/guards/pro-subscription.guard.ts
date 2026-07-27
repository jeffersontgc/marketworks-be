import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { DataSource } from 'typeorm';
import { ValidatedUser } from '../strategies/jwt.strategy';

/**
 * Llave de servidor del plan Pro. Usar SIEMPRE detrás de GqlAuthGuard:
 *   @UseGuards(GqlAuthGuard, ProSubscriptionGuard)
 *
 * Verifica dos cosas:
 * 1. Dueño: si la query recibe `professionalUuid` (o `serviceUuid`), debe
 *    corresponder al usuario autenticado — nadie consulta datos de otro.
 * 2. Pro: el usuario tiene una suscripción activa (active/trialing). Si no,
 *    ForbiddenException — aunque llame a la API directamente sin pasar por la app.
 */
@Injectable()
export class ProSubscriptionGuard implements CanActivate {
  constructor(private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const gqlCtx = GqlExecutionContext.create(context);
    const user = gqlCtx.getContext().req?.user as ValidatedUser | undefined;
    if (!user?.uuid) throw new UnauthorizedException();

    const args = gqlCtx.getArgs() as {
      professionalUuid?: string;
      serviceUuid?: string;
    };

    // 1) Dueño de los datos.
    if (args?.professionalUuid && args.professionalUuid !== user.uuid) {
      throw new ForbiddenException('Solo puede consultar sus propios datos.');
    }
    if (!args?.professionalUuid && args?.serviceUuid) {
      const owns: { c: string }[] = await this.dataSource.query(
        `SELECT 1 AS c
           FROM services s
           JOIN users u ON u.id = s.professional_id
          WHERE s.uuid = $1 AND u.uuid = $2
          LIMIT 1`,
        [args.serviceUuid, user.uuid],
      );
      if (owns.length === 0) {
        throw new ForbiddenException('Solo puede consultar sus propios datos.');
      }
    }

    // 2) Suscripción Pro activa.
    const rows: { c: string }[] = await this.dataSource.query(
      `SELECT 1 AS c
         FROM subscriptions s
         JOIN users u ON u.id = s.user_id
        WHERE u.uuid = $1
          AND s.status IN ('active', 'trialing')
          AND s."deletedAt" IS NULL
        LIMIT 1`,
      [user.uuid],
    );
    if (rows.length === 0) {
      throw new ForbiddenException(
        'Esta función está disponible solo con el plan Pro.',
      );
    }

    return true;
  }
}
