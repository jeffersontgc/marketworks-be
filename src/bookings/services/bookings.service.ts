import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not, MoreThanOrEqual } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking } from '../entities/booking.entity';
import {
  BookingSort,
  BookingStatus,
  ReportStatus,
  UserRole,
} from '../../utils/enums';
import { Review } from '../entities/review.entity';
import { UserReport } from '../entities/user-report.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { CreateBookingInput } from '../dto/create-booking.input';
import { UpdateBookingInput } from '../dto/update-booking.input';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';
import { CreateReviewInput } from '../dto/create-review.input';
import { CreateUserReportInput } from '../dto/create-user-report.input';
import { SuccessResponse } from '../../utils/models/success';
import { orderByIds } from '../../utils/order-by-ids';
import { ProfessionalDashboardStats } from '../models/professional-dashboard-stats';
import { ProfessionalAdvancedStats } from '../models/professional-advanced-stats';
import { BookingCounts } from '../models/booking-counts';
import {
  ACTIVE_BOOKING_STATUSES,
  BookingParty,
  canTransitionBooking,
  generateStartPin,
} from '../policies/booking-transitions';

/** Usuario autenticado que opera sobre reservas (sale del JWT). */
export interface BookingActor {
  id: number;
  uuid: string;
  isAdmin: boolean;
}

/** Datos mínimos del token para construir el actor. */
export interface AuthenticatedUser {
  uuid: string;
  role: UserRole | null;
}

const BOOKING_RELATIONS = {
  client: true,
  professional: true,
  service: true,
  review: true,
  conversation: true,
  cancelledBy: true,
} as const;

/** Campos que solo un admin puede editar por `updateBooking`. */
const ADMIN_ONLY_FIELDS = [
  'scheduledDate',
  'address',
  'latitude',
  'longitude',
  'totalPrice',
] as const;

/** Reportes que siguen abiertos (no se permite duplicarlos). */
const OPEN_REPORT_STATUSES = [ReportStatus.PENDING, ReportStatus.INVESTIGATING];

/** Fila de `countForActor` (`COUNT(...)::int` llega como number). */
interface BookingCountsRow {
  all_count: number;
  active_count: number;
  completed_count: number;
  cancelled_count: number;
}

const omitUndefined = <T extends Record<string, unknown>>(
  values: T,
): Partial<T> =>
  Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(UserReport)
    private readonly reportRepo: Repository<UserReport>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ─── Actor y permisos ───────────────────────────────────────────────────────

  /** Resuelve el usuario del token a un actor con su id interno. */
  async resolveActor(user: AuthenticatedUser): Promise<BookingActor> {
    const found = await this.userRepo.findOne({
      where: { uuid: user.uuid },
      select: { id: true, uuid: true },
    });
    if (!found) throw new ForbiddenException('Sesión inválida.');
    return {
      id: Number(found.id),
      uuid: found.uuid,
      isAdmin: user.role === UserRole.ADMIN,
    };
  }

  /** Papel del actor en la reserva, o null si no participa. */
  private partyOf(booking: Booking, actor: BookingActor): BookingParty | null {
    if (actor.isAdmin) return BookingParty.ADMIN;
    if (String(booking.clientId) === String(actor.id))
      return BookingParty.CLIENT;
    if (String(booking.professionalId) === String(actor.id))
      return BookingParty.PROFESSIONAL;
    return null;
  }

  /** Solo el propio usuario (o un admin) puede consultar datos de `userUuid`. */
  assertSelfOrAdmin(userUuid: string, actor: BookingActor): void {
    if (!actor.isAdmin && userUuid !== actor.uuid) {
      throw new ForbiddenException('No puede consultar datos de otro usuario.');
    }
  }

  // ─── Consultas ──────────────────────────────────────────────────────────────

  async findAll(args: FetchBookingsArgs, actor: BookingActor) {
    const { page, take, status, statuses, sort, clientUuid, professionalUuid } =
      args;
    if (clientUuid) this.assertSelfOrAdmin(clientUuid, actor);
    if (professionalUuid) this.assertSelfOrAdmin(professionalUuid, actor);
    const skip = (page - 1) * take;

    // 1. Ids filtrados, ordenados y paginados SIN joins (el orden por CASE y la
    //    paginación con relaciones cargadas no se llevan bien en TypeORM).
    const idsQuery = this.bookingRepo
      .createQueryBuilder('booking')
      .select('booking.id', 'id');

    if (clientUuid) {
      idsQuery.andWhere(
        'booking.client_id = (SELECT id FROM users WHERE uuid = :clientUuid)',
        { clientUuid },
      );
    }
    if (professionalUuid) {
      idsQuery.andWhere(
        'booking.professional_id = (SELECT id FROM users WHERE uuid = :professionalUuid)',
        { professionalUuid },
      );
    }
    // Sin filtro explícito, un no-admin solo ve las reservas donde participa.
    if (!clientUuid && !professionalUuid && !actor.isAdmin) {
      idsQuery.andWhere(
        '(booking.client_id = :actorId OR booking.professional_id = :actorId)',
        { actorId: actor.id },
      );
    }

    const statusFilter = [...(statuses ?? []), ...(status ? [status] : [])];
    if (statusFilter.length > 0) {
      idsQuery.andWhere('booking.status IN (:...statusFilter)', {
        statusFilter,
      });
    }

    const total = await idsQuery.getCount();
    this.applyBookingSort(idsQuery, sort);
    const rows = await idsQuery
      .offset(skip)
      .limit(take)
      .getRawMany<{ id: string }>();
    const ids = rows.map((row) => row.id);

    // 2. Solo la página se carga con sus relaciones, en el orden calculado.
    const found = ids.length
      ? await this.bookingRepo.find({
          where: { id: In(ids) },
          relations: BOOKING_RELATIONS,
        })
      : [];

    const lastPage = Math.ceil(total / take);
    return {
      data: orderByIds(found, ids),
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  private applyBookingSort(
    query: ReturnType<Repository<Booking>['createQueryBuilder']>,
    sort: BookingSort,
  ): void {
    switch (sort) {
      case BookingSort.ACTIVE_FIRST:
        query
          .addSelect(
            'CASE WHEN booking.status IN (:...activeStatuses) THEN 0 ELSE 1 END',
            'active_rank',
          )
          .setParameter('activeStatuses', ACTIVE_BOOKING_STATUSES)
          .orderBy('active_rank', 'ASC')
          .addOrderBy('booking.scheduledAt', 'DESC');
        break;
      case BookingSort.SCHEDULED_ASC:
        query.orderBy('booking.scheduledAt', 'ASC');
        break;
      case BookingSort.SCHEDULED_DESC:
        query.orderBy('booking.scheduledAt', 'DESC');
        break;
      default:
        query.orderBy('booking.createdAt', 'DESC');
    }
    // Desempate estable para que la paginación no repita ni salte filas.
    query.addOrderBy('booking.id', 'DESC');
  }

  /** Conteos de los filtros de "Mis reservas" sobre todo el historial. */
  async countForActor(
    actor: BookingActor,
    asProfessional: boolean,
  ): Promise<BookingCounts> {
    const ownerColumn = asProfessional ? 'professional_id' : 'client_id';
    const [counts]: BookingCountsRow[] = await this.bookingRepo.query(
      `SELECT COUNT(*)::int AS all_count,
              COUNT(*) FILTER (WHERE status = ANY($2::booking_status[]))::int AS active_count,
              COUNT(*) FILTER (WHERE status = $3)::int AS completed_count,
              COUNT(*) FILTER (WHERE status = $4)::int AS cancelled_count
         FROM bookings
        WHERE ${ownerColumn} = $1 AND "deletedAt" IS NULL`,
      [
        actor.id,
        ACTIVE_BOOKING_STATUSES,
        BookingStatus.COMPLETED,
        BookingStatus.CANCELLED,
      ],
    );
    return {
      all: Number(counts?.all_count ?? 0),
      active: Number(counts?.active_count ?? 0),
      completed: Number(counts?.completed_count ?? 0),
      cancelled: Number(counts?.cancelled_count ?? 0),
    };
  }

  /**
   * Agenda del profesional: próximas reservas activas (pendientes/aceptadas)
   * con fecha futura, ordenadas por fecha ascendente. Filtrada y ordenada en
   * el backend (hora del servidor) para no depender del límite de la lista
   * general ni del reloj del dispositivo.
   */
  async findUpcoming(professionalUuid: string, take = 10): Promise<Booking[]> {
    return this.bookingRepo.find({
      where: {
        professional: { uuid: professionalUuid },
        status: In([BookingStatus.PENDING, BookingStatus.ACCEPTED]),
        scheduledAt: MoreThanOrEqual(new Date()),
      },
      relations: BOOKING_RELATIONS,
      order: { scheduledAt: 'ASC' },
      take,
    });
  }

  /**
   * Métricas agregadas del dashboard (tasa de aceptación y reseñas sin
   * responder), calculadas sobre TODO el histórico del profesional.
   */
  async getDashboardStats(
    professionalUuid: string,
  ): Promise<ProfessionalDashboardStats> {
    const user = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!user) return { acceptanceRate: 0, pendingReplyCount: 0 };
    const professionalId = user.id;

    const bookingCounts: { decided: string; cancelled: string }[] =
      await this.bookingRepo.query(
        `SELECT
         COUNT(*) FILTER (WHERE status <> $2) AS decided,
         COUNT(*) FILTER (WHERE status = $3) AS cancelled
       FROM bookings
       WHERE professional_id = $1 AND "deletedAt" IS NULL`,
        [professionalId, BookingStatus.PENDING, BookingStatus.CANCELLED],
      );
    const decided = Number(bookingCounts[0]?.decided ?? 0);
    const cancelled = Number(bookingCounts[0]?.cancelled ?? 0);
    const acceptanceRate =
      decided > 0 ? Math.round(((decided - cancelled) / decided) * 100) : 0;

    const unansweredReviews: { total: string }[] = await this.reviewRepo.query(
      `SELECT COUNT(*) AS total
         FROM reviews
        WHERE professional_id = $1
          AND "deletedAt" IS NULL
          AND (reply_text IS NULL OR reply_text = '')`,
      [professionalId],
    );
    const pendingReplyCount = Number(unansweredReviews[0]?.total ?? 0);

    return { acceptanceRate, pendingReplyCount };
  }

  /**
   * Estadísticas avanzadas (Pro): distribución de calificaciones (1★..5★),
   * recurrencia de clientes y rendimiento por servicio. Todo sobre el histórico
   * completo (no la lista acotada del cliente).
   */
  async getAdvancedStats(
    professionalUuid: string,
  ): Promise<ProfessionalAdvancedStats> {
    const empty: ProfessionalAdvancedStats = {
      ratingDistribution: [1, 2, 3, 4, 5].map((stars) => ({ stars, count: 0 })),
      totalClientsCount: 0,
      repeatClientsCount: 0,
      repeatClientRate: 0,
      serviceBreakdown: [],
      favoritesCount: 0,
    };

    const user = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!user) return empty;
    const professionalId = user.id;

    // ── B1: distribución de calificaciones ──────────────────────────────────
    const ratingRows: { rating: number; count: string }[] =
      await this.reviewRepo.query(
        `SELECT rating, COUNT(*)::int AS count
           FROM reviews
          WHERE professional_id = $1 AND "deletedAt" IS NULL
          GROUP BY rating`,
        [professionalId],
      );
    const countByStar = new Map(
      ratingRows.map((row) => [Number(row.rating), Number(row.count)]),
    );
    const ratingDistribution = [1, 2, 3, 4, 5].map((stars) => ({
      stars,
      count: countByStar.get(stars) ?? 0,
    }));

    // ── B2: recurrencia de clientes (sobre trabajos completados) ─────────────
    const clientRows: { jobs: string }[] = await this.bookingRepo.query(
      `SELECT COUNT(*)::int AS jobs
         FROM bookings
        WHERE professional_id = $1 AND status = $2 AND "deletedAt" IS NULL
        GROUP BY client_id`,
      [professionalId, BookingStatus.COMPLETED],
    );
    const totalClientsCount = clientRows.length;
    const repeatClientsCount = clientRows.filter(
      (row) => Number(row.jobs) > 1,
    ).length;
    const repeatClientRate =
      totalClientsCount > 0
        ? Math.round((repeatClientsCount / totalClientsCount) * 100)
        : 0;

    // ── B3: rendimiento por servicio (completados) ───────────────────────────
    const serviceRows: {
      uuid: string | null;
      title: string | null;
      bookings_count: string;
      revenue: string;
    }[] = await this.bookingRepo.query(
      `SELECT s.uuid AS uuid,
              s.title AS title,
              COUNT(*)::int AS bookings_count,
              COALESCE(SUM(b.total_price), 0)::float AS revenue
         FROM bookings b
         JOIN services s ON s.id = b.service_id
        WHERE b.professional_id = $1
          AND b.status = $2
          AND b."deletedAt" IS NULL
        GROUP BY s.uuid, s.title
        ORDER BY revenue DESC
        LIMIT 10`,
      [professionalId, BookingStatus.COMPLETED],
    );
    const serviceBreakdown = serviceRows.map((row) => ({
      serviceUuid: row.uuid,
      title: row.title ?? 'Servicio',
      bookingsCount: Number(row.bookings_count),
      revenueNio: Number(row.revenue),
    }));

    // ── Señales de demanda: guardados en favoritos ──────────────────────────
    const favoriteRows: { total: string }[] = await this.bookingRepo.query(
      `SELECT COUNT(DISTINCT f.user_id)::int AS total
         FROM user_favorites f
         JOIN services s ON s.id = f.service_id
        WHERE s.professional_id = $1 AND s."deletedAt" IS NULL`,
      [professionalId],
    );
    const favoritesCount = Number(favoriteRows[0]?.total ?? 0);

    return {
      ratingDistribution,
      totalClientsCount,
      repeatClientsCount,
      repeatClientRate,
      serviceBreakdown,
      favoritesCount,
    };
  }

  /** Carga la reserva sin chequear permisos (uso interno). */
  private async loadBooking(uuid: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { uuid },
      relations: BOOKING_RELATIONS,
    });
    if (!booking) throw new NotFoundException(`Booking ${uuid} no encontrado`);
    return booking;
  }

  /**
   * Reserva visible para el actor. Si no participa responde "no encontrado"
   * (no revela que existe).
   */
  async findOne(uuid: string, actor: BookingActor): Promise<Booking> {
    const booking = await this.loadBooking(uuid);
    if (!this.partyOf(booking, actor)) {
      throw new NotFoundException(`Booking ${uuid} no encontrado`);
    }
    return booking;
  }

  // ─── Mutaciones ─────────────────────────────────────────────────────────────

  async create(
    args: CreateBookingInput,
    actor: BookingActor,
  ): Promise<SuccessResponse> {
    const {
      clientUuid,
      professionalUuid,
      serviceUuid,
      scheduledDate,
      ...rest
    } = args;
    // Solo el CLIENTE agenda (regla de dominio): no se crea a nombre de otro.
    this.assertSelfOrAdmin(clientUuid, actor);

    const client = await this.userRepo.findOne({ where: { uuid: clientUuid } });
    if (!client) throw new NotFoundException(`Cliente ${clientUuid} no existe`);

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional)
      throw new NotFoundException(`Profesional ${professionalUuid} no existe`);

    let service: Service | undefined;
    if (serviceUuid) {
      service =
        (await this.serviceRepo.findOne({
          where: { uuid: serviceUuid },
        })) ?? undefined;
      if (!service)
        throw new NotFoundException(`Servicio ${serviceUuid} no existe`);
    }

    const booking = this.bookingRepo.create({
      ...rest,
      // title/description son obligatorios; se toman del servicio si existe.
      title: service?.title ?? 'Solicitud de servicio',
      description: service?.description ?? 'Solicitud de contacto del cliente.',
      scheduledAt: scheduledDate,
      uuid: uuidv4(),
      client,
      professional,
      service,
    });

    const saved = await this.bookingRepo.save(booking);
    this.eventEmitter.emit('booking.created', { uuid: saved.uuid });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(
    args: UpdateBookingInput,
    actor: BookingActor,
  ): Promise<SuccessResponse> {
    // `args.actorUuid` se ignora: el actor sale del token.
    const { uuid, status, cancellationReason, cancellationNote } = args;
    const booking = await this.findOne(uuid, actor);
    const party = this.partyOf(booking, actor);

    if (
      party !== BookingParty.ADMIN &&
      ADMIN_ONLY_FIELDS.some((field) => args[field] !== undefined)
    ) {
      throw new ForbiddenException(
        'Solo puede cambiar el estado de la reserva.',
      );
    }
    const isCancelling = status === BookingStatus.CANCELLED;
    if ((cancellationReason || cancellationNote) && !isCancelling) {
      throw new BadRequestException(
        'El motivo de cancelación solo aplica al cancelar.',
      );
    }

    // Solo los campos que llegaron (un `undefined` no debe pisar la columna).
    const patch: Partial<Booking> = omitUndefined({
      scheduledAt: args.scheduledDate,
      address: args.address,
      latitude: args.latitude,
      longitude: args.longitude,
      totalPrice: args.totalPrice,
    });

    if (status && status !== booking.status) {
      if (!canTransitionBooking(party, booking.status, status)) {
        throw new BadRequestException(
          'No se puede cambiar la reserva a ese estado.',
        );
      }
      await this.assertSingleActiveJob(booking, status);
      patch.status = status;
      // Aceptar desde el botón también debe dejar listo el PIN de inicio.
      if (status === BookingStatus.ACCEPTED && !booking.startPin) {
        patch.startPin = generateStartPin();
      }
      if (isCancelling) {
        patch.cancelledAt = new Date();
        patch.cancelledById = actor.id;
        patch.cancellationReason = cancellationReason ?? null;
        patch.cancellationNote = cancellationNote?.trim() || null;
      }
    }

    if (Object.keys(patch).length === 0) return { status: 'ok', uuid };

    await this.bookingRepo.update({ id: booking.id }, patch);
    this.eventEmitter.emit('booking.updated', {
      uuid,
      status: patch.status,
      actorUuid: actor.uuid,
      cancellationReason: patch.cancellationReason ?? undefined,
    });
    return { status: 'ok', uuid };
  }

  /** Solo puede haber UN trabajo en curso (en camino o en progreso) a la vez. */
  private async assertSingleActiveJob(
    booking: Booking,
    nextStatus: BookingStatus,
  ): Promise<void> {
    if (nextStatus !== BookingStatus.ON_THE_WAY) return;
    const activeCount = await this.bookingRepo.count({
      where: {
        professionalId: booking.professionalId,
        id: Not(booking.id),
        status: In([BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS]),
      },
    });
    if (activeCount > 0) {
      throw new BadRequestException(
        'Ya tienes un trabajo en curso. Termínalo antes de iniciar otro.',
      );
    }
  }

  async remove(uuid: string, actor: BookingActor): Promise<SuccessResponse> {
    if (!actor.isAdmin) {
      throw new ForbiddenException(
        'Solo un administrador puede eliminar reservas.',
      );
    }
    const booking = await this.loadBooking(uuid);
    await this.bookingRepo.softDelete({ id: booking.id });
    return { status: 'ok', uuid };
  }

  /**
   * El profesional inicia el trabajo ingresando el PIN que le da el cliente.
   * Valida el PIN y que la reserva esté ACEPTADA; pasa a EN PROGRESO.
   */
  async startWithPin(
    uuid: string,
    pin: string,
    actor: BookingActor,
  ): Promise<SuccessResponse> {
    const booking = await this.findOne(uuid, actor);
    const party = this.partyOf(booking, actor);
    if (party !== BookingParty.PROFESSIONAL && party !== BookingParty.ADMIN) {
      throw new ForbiddenException(
        'Solo el profesional de la reserva puede iniciarla.',
      );
    }

    if (
      booking.status !== BookingStatus.ACCEPTED &&
      booking.status !== BookingStatus.ON_THE_WAY
    ) {
      throw new BadRequestException(
        'Solo puedes iniciar una reserva aceptada o en camino.',
      );
    }
    if (!booking.startPin || booking.startPin !== pin.trim()) {
      throw new BadRequestException('El PIN no es correcto.');
    }

    await this.bookingRepo.update(
      { id: booking.id },
      { status: BookingStatus.IN_PROGRESS, startedAt: new Date() },
    );
    this.eventEmitter.emit('booking.updated', {
      uuid,
      status: BookingStatus.IN_PROGRESS,
      actorUuid: actor.uuid,
    });
    return { status: 'ok', uuid };
  }

  /** El PIN solo lo ve el cliente de la reserva (o un admin). */
  canSeeStartPin(booking: Booking, viewer?: AuthenticatedUser | null): boolean {
    if (!viewer) return false;
    if (viewer.role === UserRole.ADMIN) return true;
    return !!booking.client && booking.client.uuid === viewer.uuid;
  }

  // --- Reviews ---
  /** Reseñas recibidas por un profesional (con cliente y servicio). */
  async findReviews(professionalUuid: string, take = 20): Promise<Review[]> {
    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional) return [];
    return this.reviewRepo.find({
      where: { professionalId: professional.id },
      relations: { client: true, booking: { service: true } },
      order: { createdAt: 'DESC' },
      take,
    });
  }

  /**
   * Reseña del CLIENTE de una reserva COMPLETADA (una por reserva). Cliente y
   * profesional salen de la reserva, no del input.
   */
  async createReview(
    args: CreateReviewInput,
    actor: BookingActor,
  ): Promise<SuccessResponse> {
    const { bookingUuid, rating, comment } = args;
    const booking = await this.findOne(bookingUuid, actor);

    if (
      this.partyOf(booking, actor) !== BookingParty.CLIENT &&
      !actor.isAdmin
    ) {
      throw new ForbiddenException(
        'Solo el cliente de la reserva puede calificarla.',
      );
    }
    if (booking.status !== BookingStatus.COMPLETED) {
      throw new BadRequestException(
        'Solo puede calificar un trabajo completado.',
      );
    }
    if (booking.review) {
      throw new ConflictException(
        `El booking ${bookingUuid} ya cuenta con una reseña`,
      );
    }

    const { client, professional } = booking;
    const review = this.reviewRepo.create({
      rating,
      comment: comment?.trim() || undefined,
      uuid: uuidv4(),
      booking,
      client,
      professional,
    });

    const saved = await this.reviewRepo.save(review);
    this.eventEmitter.emit('review.created', {
      professionalUuid: professional.uuid,
      professionalId: professional.id,
      clientName: `${client.firstname} ${client.lastname}`.trim(),
      rating: saved.rating,
      bookingUuid: booking.uuid,
    });
    return { status: 'ok', uuid: saved.uuid };
  }

  // --- Reports ---
  /**
   * Reporte de quien está logueado. Si va ligado a una reserva, el reportado
   * debe ser la contraparte. No se duplican reportes abiertos.
   */
  async createReport(
    args: CreateUserReportInput,
    actor: BookingActor,
  ): Promise<SuccessResponse> {
    const { reportedUuid, bookingUuid, reason, description } = args;
    if (reportedUuid === actor.uuid) {
      throw new BadRequestException('No puede reportarse a sí mismo.');
    }

    const reporter = await this.userRepo.findOne({ where: { id: actor.id } });
    if (!reporter) throw new ForbiddenException('Sesión inválida.');

    const reported = await this.userRepo.findOne({
      where: { uuid: reportedUuid },
    });
    if (!reported)
      throw new NotFoundException(`Reportado ${reportedUuid} no existe`);

    let booking: Booking | undefined;
    if (bookingUuid) {
      booking = await this.findOne(bookingUuid, actor);
      const participantIds = [booking.clientId, booking.professionalId].map(
        String,
      );
      if (!participantIds.includes(String(reported.id))) {
        throw new BadRequestException(
          'Solo puede reportar a la otra parte de la reserva.',
        );
      }
    }

    const openReport = await this.reportRepo.findOne({
      where: {
        reporterId: reporter.id,
        reportedId: reported.id,
        bookingId: booking ? booking.id : IsNull(),
        status: In(OPEN_REPORT_STATUSES),
      },
    });
    if (openReport) {
      throw new ConflictException(
        'Ya envió un reporte sobre esto y lo estamos revisando.',
      );
    }

    const report = this.reportRepo.create({
      reason,
      // La columna es NOT NULL: sin detalles se guarda vacío.
      description: description?.trim() ?? '',
      uuid: uuidv4(),
      reporter,
      reported,
      booking,
    });

    const saved = await this.reportRepo.save(report);
    this.eventEmitter.emit('report.created', {
      reportedUuid: reported.uuid,
      reason: saved.reason,
      status: saved.status,
    });
    return { status: 'ok', uuid: saved.uuid };
  }
}
