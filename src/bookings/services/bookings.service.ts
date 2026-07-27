import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not, MoreThanOrEqual } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking } from '../entities/booking.entity';
import { BookingStatus } from '../../utils/enums';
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
import { ProfessionalDashboardStats } from '../models/professional-dashboard-stats';
import { ProfessionalAdvancedStats } from '../models/professional-advanced-stats';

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

  async findAll(args: FetchBookingsArgs) {
    const { page, take, status, clientUuid, professionalUuid } = args;
    const skip = (page - 1) * take;

    const where: any = {};
    if (status) where.status = status;
    if (clientUuid) where.client = { uuid: clientUuid };
    if (professionalUuid) where.professional = { uuid: professionalUuid };

    const [data, total] = await this.bookingRepo.findAndCount({
      where,
      relations: {
        client: true,
        professional: true,
        service: true,
        review: true,
        conversation: true,
      },
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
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
      relations: {
        client: true,
        professional: true,
        service: true,
        review: true,
        conversation: true,
      },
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
    const proId = user.id;

    const bk = await this.bookingRepo.query(
      `SELECT
         COUNT(*) FILTER (WHERE status <> $2) AS decided,
         COUNT(*) FILTER (WHERE status = $3) AS cancelled
       FROM bookings
       WHERE professional_id = $1 AND "deletedAt" IS NULL`,
      [proId, BookingStatus.PENDING, BookingStatus.CANCELLED],
    );
    const decided = Number(bk[0]?.decided ?? 0);
    const cancelled = Number(bk[0]?.cancelled ?? 0);
    const acceptanceRate =
      decided > 0 ? Math.round(((decided - cancelled) / decided) * 100) : 0;

    const rv = await this.reviewRepo.query(
      `SELECT COUNT(*) AS c
         FROM reviews
        WHERE professional_id = $1
          AND "deletedAt" IS NULL
          AND (reply_text IS NULL OR reply_text = '')`,
      [proId],
    );
    const pendingReplyCount = Number(rv[0]?.c ?? 0);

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
      followersCount: 0,
    };

    const user = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!user) return empty;
    const proId = user.id;

    // ── B1: distribución de calificaciones ──────────────────────────────────
    const ratingRows: { rating: number; count: string }[] =
      await this.reviewRepo.query(
        `SELECT rating, COUNT(*)::int AS count
           FROM reviews
          WHERE professional_id = $1 AND "deletedAt" IS NULL
          GROUP BY rating`,
        [proId],
      );
    const byStar = new Map(
      ratingRows.map((r) => [Number(r.rating), Number(r.count)]),
    );
    const ratingDistribution = [1, 2, 3, 4, 5].map((stars) => ({
      stars,
      count: byStar.get(stars) ?? 0,
    }));

    // ── B2: recurrencia de clientes (sobre trabajos completados) ─────────────
    const clientRows: { c: string }[] = await this.bookingRepo.query(
      `SELECT COUNT(*)::int AS c
         FROM bookings
        WHERE professional_id = $1 AND status = $2 AND "deletedAt" IS NULL
        GROUP BY client_id`,
      [proId, BookingStatus.COMPLETED],
    );
    const totalClientsCount = clientRows.length;
    const repeatClientsCount = clientRows.filter(
      (r) => Number(r.c) > 1,
    ).length;
    const repeatClientRate =
      totalClientsCount > 0
        ? Math.round((repeatClientsCount / totalClientsCount) * 100)
        : 0;

    // ── B3: rendimiento por servicio (completados) ───────────────────────────
    const svcRows: {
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
      [proId, BookingStatus.COMPLETED],
    );
    const serviceBreakdown = svcRows.map((r) => ({
      serviceUuid: r.uuid,
      title: r.title ?? 'Servicio',
      bookingsCount: Number(r.bookings_count),
      revenueNio: Number(r.revenue),
    }));

    // ── Señales de demanda: guardados en favoritos + seguidores ─────────────
    const favRows: { c: string }[] = await this.bookingRepo.query(
      `SELECT COUNT(DISTINCT f.user_id)::int AS c
         FROM user_favorites f
         JOIN services s ON s.id = f.service_id
        WHERE s.professional_id = $1 AND s."deletedAt" IS NULL`,
      [proId],
    );
    const favoritesCount = Number(favRows[0]?.c ?? 0);
    const followersCount = Number(user.followersCount ?? 0);

    return {
      ratingDistribution,
      totalClientsCount,
      repeatClientsCount,
      repeatClientRate,
      serviceBreakdown,
      favoritesCount,
      followersCount,
    };
  }

  async findOne(uuid: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { uuid },
      relations: {
        client: true,
        professional: true,
        service: true,
        review: true,
        conversation: true,
      },
    });
    if (!booking) throw new NotFoundException(`Booking ${uuid} no encontrado`);
    return booking;
  }

  async create(args: CreateBookingInput): Promise<SuccessResponse> {
    const { clientUuid, professionalUuid, serviceUuid, scheduledDate, ...rest } =
      args;

    const client = await this.userRepo.findOne({ where: { uuid: clientUuid } });
    if (!client) throw new NotFoundException(`Cliente ${clientUuid} no existe`);

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional)
      throw new NotFoundException(`Profesional ${professionalUuid} no existe`);

    let service: Service | undefined;
    if (serviceUuid) {
      service = await this.serviceRepo.findOne({
        where: { uuid: serviceUuid },
      });
      if (!service)
        throw new NotFoundException(`Servicio ${serviceUuid} no existe`);
    }

    const booking = this.bookingRepo.create({
      ...rest,
      // title/description son obligatorios; se toman del servicio si existe.
      title: service?.title ?? 'Solicitud de servicio',
      description:
        service?.description ?? 'Solicitud de contacto del cliente.',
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

  async update(args: UpdateBookingInput): Promise<SuccessResponse> {
    // `actorUuid` no es columna: solo viaja en el evento para notificaciones.
    const { uuid, actorUuid, ...rest } = args;
    const booking = await this.findOne(uuid);

    // Solo puede haber UN trabajo activo (en camino o en progreso) a la vez.
    // Puede tener varios "aceptados", pero solo arranca uno hasta terminarlo.
    if (rest.status === BookingStatus.ON_THE_WAY) {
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

    await this.bookingRepo.update({ id: booking.id }, rest);
    this.eventEmitter.emit('booking.updated', {
      uuid,
      status: rest.status,
      actorUuid,
    });
    return { status: 'ok', uuid };
  }

  async remove(uuid: string): Promise<SuccessResponse> {
    const booking = await this.findOne(uuid);
    await this.bookingRepo.softDelete({ id: booking.id });
    return { status: 'ok', uuid };
  }

  /**
   * El profesional inicia el trabajo ingresando el PIN que le da el cliente.
   * Valida el PIN y que la reserva esté ACEPTADA; pasa a EN PROGRESO.
   */
  async startWithPin(uuid: string, pin: string): Promise<SuccessResponse> {
    const booking = await this.findOne(uuid);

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
    });
    return { status: 'ok', uuid };
  }

  // --- Reviews ---
  /** Reseñas recibidas por un profesional (con cliente y servicio). */
  async findReviews(professionalUuid: string, take = 20): Promise<Review[]> {
    const pro = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!pro) return [];
    return this.reviewRepo.find({
      where: { professionalId: pro.id },
      relations: { client: true, booking: { service: true } },
      order: { createdAt: 'DESC' },
      take,
    });
  }

  async createReview(args: CreateReviewInput): Promise<SuccessResponse> {
    const { bookingUuid, clientUuid, professionalUuid, ...rest } = args;

    const booking = await this.bookingRepo.findOne({
      where: { uuid: bookingUuid },
      relations: { review: true },
    });
    if (!booking)
      throw new NotFoundException(`Booking ${bookingUuid} no existe`);
    if (booking.review)
      throw new BadRequestException(
        `El booking ${bookingUuid} ya cuenta con una reseña`,
      );

    const client = await this.userRepo.findOne({ where: { uuid: clientUuid } });
    if (!client) throw new NotFoundException(`Cliente ${clientUuid} no existe`);

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional)
      throw new NotFoundException(`Profesional ${professionalUuid} no existe`);

    const review = this.reviewRepo.create({
      ...rest,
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
  async createReport(args: CreateUserReportInput): Promise<SuccessResponse> {
    const { reporterUuid, reportedUuid, bookingUuid, ...rest } = args;

    const reporter = await this.userRepo.findOne({
      where: { uuid: reporterUuid },
    });
    if (!reporter)
      throw new NotFoundException(`Reportero ${reporterUuid} no existe`);

    const reported = await this.userRepo.findOne({
      where: { uuid: reportedUuid },
    });
    if (!reported)
      throw new NotFoundException(`Reportado ${reportedUuid} no existe`);

    let booking: Booking | undefined;
    if (bookingUuid) {
      booking = await this.bookingRepo.findOne({
        where: { uuid: bookingUuid },
      });
      if (!booking)
        throw new NotFoundException(`Booking ${bookingUuid} no existe`);
    }

    const report = this.reportRepo.create({
      ...rest,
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
