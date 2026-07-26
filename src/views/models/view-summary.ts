import { ObjectType, Field, Int } from '@nestjs/graphql';

/** Vistas acumuladas de un servicio del profesional. */
@ObjectType()
export class ServiceViewCount {
  @Field(() => String)
  serviceUuid: string;

  @Field(() => String)
  title: string;

  /** Total de vistas (suma de contadores). */
  @Field(() => Int)
  viewsCount: number;

  /** Clientes distintos que lo vieron. */
  @Field(() => Int)
  viewersCount: number;
}

/**
 * Resumen de vistas del profesional (conteos — disponibles en todos los planes).
 * El detalle de "quién vio" va en la query `viewers` (gate Pro en el front).
 */
@ObjectType()
export class ProfessionalViewSummary {
  /** Total de vistas de perfil (suma de contadores). */
  @Field(() => Int)
  profileViewsCount: number;

  /** Clientes distintos que vieron el perfil. */
  @Field(() => Int)
  profileViewersCount: number;

  @Field(() => [ServiceViewCount])
  serviceViews: ServiceViewCount[];
}
