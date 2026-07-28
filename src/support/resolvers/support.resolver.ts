import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { SupportRoleGuard } from '../../auth/guards/support-role.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { SupportService } from '../services/support.service';
import { SupportTicket } from '../entities/support-ticket.entity';
import { SupportFaq } from '../entities/support-faq.entity';
import {
  SupportTicketsPaginated,
  SupportAgent,
  SupportMetrics,
} from '../models/support';
import {
  CreateSupportTicketInput,
  FetchSupportTicketsArgs,
  RateSupportTicketInput,
  CreateSupportFaqInput,
  UpdateSupportFaqInput,
  CreateSupportAgentInput,
  SetSupportAgentStatusInput,
} from '../dto/support.inputs';
import { SuccessResponse } from '../../utils/models/success';
import { FaqAudience, SupportTicketStatus } from '../../utils/enums';

@Resolver()
export class SupportResolver {
  constructor(private readonly supportService: SupportService) {}

  // ─── Lado usuario (app) ──────────────────────────────────────────────────────

  /** Crea un ticket de soporte (Pro sube al tope de la cola). */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  createSupportTicket(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: CreateSupportTicketInput,
  ) {
    return this.supportService.createTicket(user.uuid, input);
  }

  /** Mis solicitudes de soporte (con estado). */
  @Query(() => SupportTicketsPaginated, { name: 'mySupportTickets' })
  @UseGuards(GqlAuthGuard)
  mySupportTickets(
    @CurrentUser() user: ValidatedUser,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.supportService.myTickets(user.uuid, page, take);
  }

  /** Califica la atención de un ticket resuelto (1-5) → queda cerrado. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  rateSupportTicket(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: RateSupportTicketInput,
  ) {
    return this.supportService.rateTicket(
      user.uuid,
      input.ticketUuid,
      input.rating,
    );
  }

  /** FAQs activas para la audiencia (pantalla de Soporte del app). */
  @Query(() => [SupportFaq], { name: 'supportFaqs' })
  supportFaqs(
    @Args('audience', { type: () => FaqAudience, nullable: true })
    audience?: FaqAudience,
  ) {
    return this.supportService.listFaqs(audience);
  }

  // ─── Lado agente (app de soporte / console) ──────────────────────────────────

  /** Cola de tickets: PRO primero, luego el más antiguo. */
  @Query(() => SupportTicketsPaginated, { name: 'supportTickets' })
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  supportTickets(@Args() args: FetchSupportTicketsArgs) {
    return this.supportService.listTickets(args);
  }

  /** Detalle de un ticket. */
  @Query(() => SupportTicket, { name: 'supportTicket' })
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  supportTicket(@Args('uuid', { type: () => String }) uuid: string) {
    return this.supportService.findTicket(uuid);
  }

  /** El agente toma el ticket. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  assignSupportTicket(
    @CurrentUser() agent: ValidatedUser,
    @Args('ticketUuid', { type: () => String }) ticketUuid: string,
  ) {
    return this.supportService.assignTicket(ticketUuid, agent.uuid);
  }

  /** El agente responde (crea/reusa el chat de soporte). Devuelve el uuid de la conversación. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  replySupportTicket(
    @CurrentUser() agent: ValidatedUser,
    @Args('ticketUuid', { type: () => String }) ticketUuid: string,
    @Args('content', { type: () => String }) content: string,
  ) {
    return this.supportService.replyTicket(ticketUuid, agent.uuid, content);
  }

  /** Marca el ticket como resuelto (notifica al usuario). */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  resolveSupportTicket(
    @Args('ticketUuid', { type: () => String }) ticketUuid: string,
  ) {
    return this.supportService.resolveTicket(ticketUuid);
  }

  /** Mueve el ticket a cualquier estado del timeline (RESOLVED notifica). */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  updateSupportTicketStatus(
    @Args('ticketUuid', { type: () => String }) ticketUuid: string,
    @Args('status', { type: () => SupportTicketStatus })
    status: SupportTicketStatus,
  ) {
    return this.supportService.updateStatus(ticketUuid, status);
  }

  // ─── FAQs: gestión (console) ─────────────────────────────────────────────────

  /** Todas las FAQs, incluidas inactivas (gestión). */
  @Query(() => [SupportFaq], { name: 'allSupportFaqs' })
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  allSupportFaqs() {
    return this.supportService.listAllFaqs();
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  createSupportFaq(@Args('input') input: CreateSupportFaqInput) {
    return this.supportService.createFaq(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  updateSupportFaq(@Args('input') input: UpdateSupportFaqInput) {
    return this.supportService.updateFaq(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  removeSupportFaq(@Args('uuid', { type: () => String }) uuid: string) {
    return this.supportService.removeFaq(uuid);
  }

  // ─── Agentes de soporte (console, solo ADMIN) ────────────────────────────────

  /** Lista de agentes SUPPORT con sus métricas de atención. */
  @Query(() => [SupportAgent], { name: 'supportAgents' })
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  supportAgents() {
    return this.supportService.listAgents();
  }

  /** Crea una cuenta de agente de soporte. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  createSupportAgent(@Args('input') input: CreateSupportAgentInput) {
    return this.supportService.createAgent(input);
  }

  /** Suspende o reactiva a un agente. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  setSupportAgentStatus(@Args('input') input: SetSupportAgentStatusInput) {
    return this.supportService.setAgentStatus(input);
  }

  // ─── Métricas globales (console) ─────────────────────────────────────────────

  @Query(() => SupportMetrics, { name: 'supportMetrics' })
  @UseGuards(GqlAuthGuard, SupportRoleGuard)
  supportMetrics() {
    return this.supportService.metrics();
  }
}
