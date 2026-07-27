import { ObjectType, Field, Int, Float } from '@nestjs/graphql';

/** Cantidad de reseñas para un puntaje de estrellas (1..5). */
@ObjectType()
export class RatingBucket {
  @Field(() => Int)
  stars: number;

  @Field(() => Int)
  count: number;
}

/** Rendimiento de un servicio: trabajos completados e ingresos generados. */
@ObjectType()
export class ServicePerformance {
  @Field(() => String, { nullable: true })
  serviceUuid?: string | null;

  @Field(() => String)
  title: string;

  @Field(() => Int)
  bookingsCount: number;

  @Field(() => Float)
  revenueNio: number;
}

/**
 * Estadísticas avanzadas (Pro) calculadas on-demand sobre TODO el histórico del
 * profesional: distribución de calificaciones, recurrencia de clientes y
 * rendimiento por servicio.
 */
@ObjectType()
export class ProfessionalAdvancedStats {
  /** 5 buckets (1★..5★) con su conteo. */
  @Field(() => [RatingBucket])
  ratingDistribution: RatingBucket[];

  /** Clientes distintos con al menos un trabajo completado. */
  @Field(() => Int)
  totalClientsCount: number;

  /** Clientes con 2+ trabajos completados (repiten). */
  @Field(() => Int)
  repeatClientsCount: number;

  /** % de clientes que repiten (repeatClients / totalClients * 100). */
  @Field(() => Int)
  repeatClientRate: number;

  /** Rendimiento por servicio (top por ingresos). */
  @Field(() => [ServicePerformance])
  serviceBreakdown: ServicePerformance[];

  /** Clientes distintos que guardaron alguno de sus servicios en favoritos. */
  @Field(() => Int)
  favoritesCount: number;

  /** Seguidores actuales del profesional. */
  @Field(() => Int)
  followersCount: number;
}
