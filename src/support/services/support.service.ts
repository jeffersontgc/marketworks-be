import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcrypt';
import { GraphQLError } from 'graphql';

import { SupportTicket } from '../entities/support-ticket.entity';
import { SupportFaq } from '../entities/support-faq.entity';
import { User } from '../../users/entities/user.entity';
import { Role } from '../../roles/entities/role.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { ConversationsService } from '../../conversations/services/conversations.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  CreateSupportTicketInput,
  FetchSupportTicketsArgs,
  CreateSupportFaqInput,
  UpdateSupportFaqInput,
  CreateSupportAgentInput,
  SetSupportAgentStatusInput,
} from '../dto/support.inputs';
import {
  SupportTicketsPaginated,
  SupportAgent,
  SupportMetrics,
} from '../models/support';
import { SuccessResponse } from '../../utils/models/success';
import {
  BanStatus,
  ConversationType,
  FaqAudience,
  MessageType,
  NotificationType,
  SupportTicketCategory,
  SupportTicketStatus,
  UserRole,
} from '../../utils/enums';

const TICKET_RELATIONS = {
  user: { role: true, city: true },
  assignedTo: true,
  conversation: true,
} as const;

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(SupportFaq)
    private readonly faqRepo: Repository<SupportFaq>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    private readonly conversationsService: ConversationsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ─── Tickets: lado usuario (app) ─────────────────────────────────────────────

  /** Crea un ticket. Los usuarios Pro suben al tope de la cola (soporte prioritario). */
  async createTicket(
    userUuid: string,
    input: CreateSupportTicketInput,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    // Soporte prioritario: congela si era Pro al crear el ticket.
    const proRows: { c: string }[] = await this.ticketRepo.query(
      `SELECT 1 AS c FROM subscriptions
        WHERE user_id = $1 AND status IN ('active','trialing') AND "deletedAt" IS NULL
        LIMIT 1`,
      [user.id],
    );

    const ticket = await this.ticketRepo.save(
      this.ticketRepo.create({
        uuid: uuidv4(),
        userId: user.id,
        title: input.title.trim(),
        reason: input.reason.trim(),
        category: input.category ?? SupportTicketCategory.OTHER,
        isPro: proRows.length > 0,
      }),
    );

    // Aviso in-app a los agentes de soporte (equipo pequeño).
    const agents: { id: string }[] = await this.ticketRepo.query(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
        WHERE r.value = $1 AND u."deletedAt" IS NULL`,
      [UserRole.SUPPORT],
    );
    await Promise.all(
      agents.map((a) =>
        this.notificationsService.notifyUser({
          userId: Number(a.id),
          type: NotificationType.SYSTEM,
          title: `Nuevo ticket de soporte 📮${ticket.isPro ? ' · PRO' : ''}`,
          description: `${ticket.title} — ${user.firstname} ${user.lastname}`,
        }),
      ),
    );

    return { status: 'ok', uuid: ticket.uuid };
  }

  /** Tickets del usuario (para "Mis solicitudes" en la pantalla de soporte). */
  async myTickets(userUuid: string, page = 1, take = 10): Promise<SupportTicketsPaginated> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return { data: [], total: 0, currentPage: page, nextPage: null };

    const [data, total] = await this.ticketRepo.findAndCount({
      where: { userId: user.id },
      relations: TICKET_RELATIONS,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * take,
      take,
    });
    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      nextPage: page + 1 > lastPage ? null : page + 1,
    };
  }

  /** El dueño califica la atención (solo tickets RESUELTOS) → queda CERRADO. */
  async rateTicket(
    userUuid: string,
    ticketUuid: string,
    rating: number,
  ): Promise<SuccessResponse> {
    const ticket = await this.ticketRepo.findOne({
      where: { uuid: ticketUuid },
      relations: { user: true },
    });
    if (!ticket) throw new NotFoundException('Ticket no encontrado');
    if (ticket.user.uuid !== userUuid)
      throw new ForbiddenException('Solo puede calificar sus propios tickets.');
    if (ticket.status !== SupportTicketStatus.RESOLVED)
      throw new BadRequestException('Solo se califican tickets resueltos.');

    await this.ticketRepo.update(
      { id: ticket.id },
      { rating, status: SupportTicketStatus.CLOSED },
    );
    return { status: 'ok', uuid: ticketUuid };
  }

  // ─── Tickets: lado agente (app de soporte) ───────────────────────────────────

  /** Cola de tickets: PRO primero (soporte prioritario), luego el más antiguo. */
  async listTickets(args: FetchSupportTicketsArgs): Promise<SupportTicketsPaginated> {
    const { status, page, take } = args;
    const [data, total] = await this.ticketRepo.findAndCount({
      where: status ? { status } : {},
      relations: TICKET_RELATIONS,
      order: { isPro: 'DESC', createdAt: 'ASC' },
      skip: (page - 1) * take,
      take,
    });
    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      nextPage: page + 1 > lastPage ? null : page + 1,
    };
  }

  async findTicket(uuid: string): Promise<SupportTicket> {
    const ticket = await this.ticketRepo.findOne({
      where: { uuid },
      relations: TICKET_RELATIONS,
    });
    if (!ticket) throw new NotFoundException('Ticket no encontrado');
    return ticket;
  }

  /** El agente toma el ticket (pasa a EN PROGRESO). */
  async assignTicket(
    ticketUuid: string,
    agentUuid: string,
  ): Promise<SuccessResponse> {
    const [ticket, agent] = await Promise.all([
      this.findTicket(ticketUuid),
      this.userRepo.findOne({ where: { uuid: agentUuid } }),
    ]);
    if (!agent) throw new NotFoundException('Agente no encontrado');
    if (ticket.status === SupportTicketStatus.CLOSED)
      throw new BadRequestException('El ticket ya está cerrado.');

    await this.ticketRepo.update(
      { id: ticket.id },
      { assignedToId: agent.id, status: SupportTicketStatus.IN_PROGRESS },
    );
    return { status: 'ok', uuid: ticketUuid };
  }

  /**
   * El agente responde: crea (o reusa) la conversación de SOPORTE del ticket y
   * envía el mensaje. El usuario lo recibe en Mensajes + notificación push.
   * Devuelve el uuid de la conversación.
   */
  async replyTicket(
    ticketUuid: string,
    agentUuid: string,
    content: string,
  ): Promise<SuccessResponse> {
    const [ticket, agent] = await Promise.all([
      this.findTicket(ticketUuid),
      this.userRepo.findOne({ where: { uuid: agentUuid } }),
    ]);
    if (!agent) throw new NotFoundException('Agente no encontrado');
    if (ticket.status === SupportTicketStatus.CLOSED)
      throw new BadRequestException('El ticket ya está cerrado.');

    // Conversación del ticket (una sola; se crea en la primera respuesta).
    let conversation = ticket.conversationId
      ? await this.conversationRepo.findOne({
          where: { id: ticket.conversationId },
        })
      : null;
    if (!conversation) {
      conversation = await this.conversationRepo.save(
        this.conversationRepo.create({
          uuid: uuidv4(),
          type: ConversationType.SUPPORT,
          clientId: ticket.userId,
          professionalId: agent.id,
          bookingId: null,
        }),
      );
    }

    await this.conversationsService.sendMessage({
      conversationUuid: conversation.uuid,
      senderUuid: agent.uuid,
      messageType: MessageType.TEXT,
      content,
    });

    await this.ticketRepo.update(
      { id: ticket.id },
      {
        conversationId: conversation.id,
        assignedToId: ticket.assignedToId ?? agent.id,
        status: SupportTicketStatus.IN_PROGRESS,
        // NOW() del lado de la BD: created_at también lo pone Postgres; mezclar
        // con new Date() (hora local de Node) desfasa las métricas de respuesta.
        firstResponseAt: ticket.firstResponseAt ?? (() => 'NOW()'),
      },
    );

    return { status: 'ok', uuid: conversation.uuid };
  }

  /** Marca el ticket como resuelto y le pide al usuario calificar. */
  /**
   * Mueve el ticket a cualquier estado del timeline (panel de soporte).
   * RESOLVED delega en resolveTicket (notifica al usuario y marca resolvedAt);
   * volver a OPEN/IN_PROGRESS desde RESOLVED limpia resolvedAt (reabierto).
   */
  async updateStatus(
    ticketUuid: string,
    status: SupportTicketStatus,
  ): Promise<SuccessResponse> {
    const ticket = await this.findTicket(ticketUuid);
    if (ticket.status === status) return { status: 'ok', uuid: ticketUuid };

    if (status === SupportTicketStatus.RESOLVED)
      return this.resolveTicket(ticketUuid);

    await this.ticketRepo.update(
      { id: ticket.id },
      {
        status,
        // Reabrir un ticket resuelto deja de contar como resuelto.
        resolvedAt:
          status === SupportTicketStatus.CLOSED ? ticket.resolvedAt : null,
      },
    );
    return { status: 'ok', uuid: ticketUuid };
  }

  async resolveTicket(ticketUuid: string): Promise<SuccessResponse> {
    const ticket = await this.findTicket(ticketUuid);
    if (ticket.status === SupportTicketStatus.CLOSED)
      throw new BadRequestException('El ticket ya está cerrado.');

    await this.ticketRepo.update(
      { id: ticket.id },
      // NOW() de la BD (ver nota en replyTicket: no mezclar relojes).
      { status: SupportTicketStatus.RESOLVED, resolvedAt: () => 'NOW()' },
    );

    await this.notificationsService.notifyUser({
      userId: ticket.userId,
      type: NotificationType.SYSTEM,
      title: 'Su ticket de soporte fue resuelto ✅',
      description: `"${ticket.title}" — Si el problema persiste, contáctenos de nuevo. Califique la atención desde Soporte.`,
    });

    return { status: 'ok', uuid: ticketUuid };
  }

  // ─── FAQs ────────────────────────────────────────────────────────────────────

  /** FAQs activas para el rol indicado (ALL + las de su audiencia). */
  async listFaqs(audience?: FaqAudience): Promise<SupportFaq[]> {
    const qb = this.faqRepo
      .createQueryBuilder('faq')
      .where('faq.is_active = true')
      .orderBy('faq.sort_order', 'ASC')
      .addOrderBy('faq.created_at', 'ASC');
    if (audience && audience !== FaqAudience.ALL) {
      qb.andWhere('faq.audience IN (:...auds)', {
        auds: [FaqAudience.ALL, audience],
      });
    }
    return qb.getMany();
  }

  /** Todas las FAQs (gestión en console, incluye inactivas). */
  async listAllFaqs(): Promise<SupportFaq[]> {
    return this.faqRepo.find({
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
  }

  async createFaq(input: CreateSupportFaqInput): Promise<SuccessResponse> {
    const faq = await this.faqRepo.save(
      this.faqRepo.create({ ...input, uuid: uuidv4() }),
    );
    return { status: 'ok', uuid: faq.uuid };
  }

  async updateFaq(input: UpdateSupportFaqInput): Promise<SuccessResponse> {
    const { uuid, ...rest } = input;
    const faq = await this.faqRepo.findOne({ where: { uuid } });
    if (!faq) throw new NotFoundException('FAQ no encontrada');
    await this.faqRepo.update({ id: faq.id }, { ...rest });
    return { status: 'ok', uuid };
  }

  async removeFaq(uuid: string): Promise<SuccessResponse> {
    const faq = await this.faqRepo.findOne({ where: { uuid } });
    if (!faq) throw new NotFoundException('FAQ no encontrada');
    await this.faqRepo.delete({ id: faq.id });
    return { status: 'ok', uuid };
  }

  // ─── Agentes de soporte (console, solo ADMIN) ────────────────────────────────

  /** Agentes SUPPORT con sus métricas de atención (tickets activos/resueltos, rating). */
  async listAgents(): Promise<SupportAgent[]> {
    const agents = await this.userRepo.find({
      where: { role: { value: UserRole.SUPPORT } },
      relations: { role: true },
      order: { createdAt: 'ASC' },
    });

    // Agregados por agente en una sola pasada (bigint llega como string).
    const rows: {
      agentId: string;
      active: string;
      resolved: string;
      avgRating: string | null;
    }[] = await this.ticketRepo
      .createQueryBuilder('t')
      .select('t.assigned_to_id', 'agentId')
      .addSelect(
        `COUNT(*) FILTER (WHERE t.status IN ('OPEN','IN_PROGRESS'))`,
        'active',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE t.status IN ('RESOLVED','CLOSED'))`,
        'resolved',
      )
      .addSelect('AVG(t.rating)', 'avgRating')
      .where('t.assigned_to_id IS NOT NULL')
      .groupBy('t.assigned_to_id')
      .getRawMany();

    const statsByAgent = new Map(rows.map((r) => [String(r.agentId), r]));

    return agents.map((a) => {
      const stats = statsByAgent.get(String(a.id));
      return {
        uuid: a.uuid,
        firstname: a.firstname,
        lastname: a.lastname,
        email: a.email,
        pictureProfile: a.pictureProfile ?? null,
        active: a.banType === BanStatus.ACTIVE,
        createdAt: a.createdAt,
        activeTickets: Number(stats?.active ?? 0),
        resolvedTickets: Number(stats?.resolved ?? 0),
        avgRating: stats?.avgRating != null ? Number(stats.avgRating) : null,
      };
    });
  }

  /** Crea una cuenta de agente (rol SUPPORT). */
  async createAgent(input: CreateSupportAgentInput): Promise<SuccessResponse> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing)
      throw new GraphQLError('El email ya está registrado', {
        extensions: { code: 'CONFLICT' },
      });

    const role = await this.roleRepo.findOne({
      where: { value: UserRole.SUPPORT },
    });
    if (!role) throw new NotFoundException('Rol SUPPORT no existe');

    const user = await this.userRepo.save(
      this.userRepo.create({
        firstname: input.firstname.trim(),
        lastname: input.lastname.trim(),
        email,
        password: await bcrypt.hash(input.password, 12),
        authProvider: 'local',
        role,
      }),
    );
    return { status: 'ok', uuid: user.uuid };
  }

  /** Suspende o reactiva a un agente (suspendido no puede iniciar sesión). */
  async setAgentStatus(
    input: SetSupportAgentStatusInput,
  ): Promise<SuccessResponse> {
    const agent = await this.userRepo.findOne({
      where: { uuid: input.uuid },
      relations: { role: true },
    });
    if (!agent) throw new NotFoundException('Agente no encontrado');
    if (agent.role?.value !== UserRole.SUPPORT)
      throw new BadRequestException('El usuario no es un agente de soporte.');

    await this.userRepo.update(
      { id: agent.id },
      { banType: input.active ? BanStatus.ACTIVE : BanStatus.PERMANENT },
    );
    return { status: 'ok', uuid: input.uuid };
  }

  // ─── Métricas globales (console) ─────────────────────────────────────────────

  async metrics(): Promise<SupportMetrics> {
    const raw: Record<string, string | null> = await this.ticketRepo
      .createQueryBuilder('t')
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE t.status = 'OPEN')`, 'open')
      .addSelect(
        `COUNT(*) FILTER (WHERE t.status = 'IN_PROGRESS')`,
        'inProgress',
      )
      .addSelect(`COUNT(*) FILTER (WHERE t.status = 'RESOLVED')`, 'resolved')
      .addSelect(`COUNT(*) FILTER (WHERE t.status = 'CLOSED')`, 'closed')
      .addSelect(`COUNT(*) FILTER (WHERE t.is_pro)`, 'proTickets')
      .addSelect(
        `COUNT(*) FILTER (WHERE t.created_at >= NOW() - INTERVAL '7 days')`,
        'last7Days',
      )
      .addSelect('AVG(t.rating)', 'avgRating')
      .addSelect(
        `AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) / 60)`,
        'avgFirstResponseMinutes',
      )
      .getRawOne();

    return {
      total: Number(raw?.total ?? 0),
      open: Number(raw?.open ?? 0),
      inProgress: Number(raw?.inProgress ?? 0),
      resolved: Number(raw?.resolved ?? 0),
      closed: Number(raw?.closed ?? 0),
      proTickets: Number(raw?.proTickets ?? 0),
      last7Days: Number(raw?.last7Days ?? 0),
      avgRating: raw?.avgRating != null ? Number(raw.avgRating) : null,
      avgFirstResponseMinutes:
        raw?.avgFirstResponseMinutes != null
          ? Number(raw.avgFirstResponseMinutes)
          : null,
    };
  }
}
