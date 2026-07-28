import { ObjectType, Field, Int, Float } from '@nestjs/graphql';
import { SupportTicket } from '../entities/support-ticket.entity';

@ObjectType()
export class SupportTicketsPaginated {
  @Field(() => [SupportTicket])
  data: SupportTicket[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;
}

/** Agente de soporte con sus métricas de atención (console). */
@ObjectType()
export class SupportAgent {
  @Field(() => String)
  uuid: string;

  @Field(() => String)
  firstname: string;

  @Field(() => String)
  lastname: string;

  @Field(() => String)
  email: string;

  @Field(() => String, { nullable: true })
  pictureProfile?: string | null;

  /** false = suspendido (no puede iniciar sesión). */
  @Field(() => Boolean)
  active: boolean;

  @Field(() => Date)
  createdAt: Date;

  /** Tickets asignados aún abiertos/en atención. */
  @Field(() => Int)
  activeTickets: number;

  /** Tickets asignados ya resueltos o cerrados. */
  @Field(() => Int)
  resolvedTickets: number;

  /** Promedio de calificación de sus tickets (1-5). */
  @Field(() => Float, { nullable: true })
  avgRating?: number | null;
}

/** Métricas globales del soporte (console). */
@ObjectType()
export class SupportMetrics {
  @Field(() => Int)
  total: number;

  @Field(() => Int)
  open: number;

  @Field(() => Int)
  inProgress: number;

  @Field(() => Int)
  resolved: number;

  @Field(() => Int)
  closed: number;

  /** Tickets de usuarios Pro (histórico). */
  @Field(() => Int)
  proTickets: number;

  /** Tickets creados en los últimos 7 días. */
  @Field(() => Int)
  last7Days: number;

  /** Promedio de calificación de la atención (1-5). */
  @Field(() => Float, { nullable: true })
  avgRating?: number | null;

  /** Minutos promedio hasta la primera respuesta. */
  @Field(() => Float, { nullable: true })
  avgFirstResponseMinutes?: number | null;
}
