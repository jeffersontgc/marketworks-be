import { ObjectType, Field, Int } from '@nestjs/graphql';

/**
 * Métricas agregadas del dashboard del profesional, calculadas server-side
 * sobre TODAS sus reservas/reseñas (no sobre la lista acotada del cliente).
 */
@ObjectType()
export class ProfessionalDashboardStats {
  /** % de solicitudes decididas que fueron aceptadas (no canceladas). */
  @Field(() => Int)
  acceptanceRate: number;

  /** Reseñas recibidas que aún no tienen respuesta del profesional. */
  @Field(() => Int)
  pendingReplyCount: number;
}
