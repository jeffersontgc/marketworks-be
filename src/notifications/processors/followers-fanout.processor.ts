import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';

import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { PushService } from '../push/push.service';
import { NotificationsService } from '../services/notifications.service';
import {
  BookingStatus,
  NotificationType,
  SubscriptionStatus,
} from '../../utils/enums';

interface FanoutJob {
  professionalId: number | string;
  serviceId: number | string;
}

interface BookingJob {
  bookingUuid: string;
  /** Para booking-reminder: fecha agendada al programar (detecta reprogramación). */
  expectedAtMs?: number;
}

interface SubscriptionJob {
  subscriptionUuid: string;
  /** Fin de período al agendar (detecta renovaciones/cambios de ciclo). */
  expectedEndMs: number;
}

const DB_BATCH = 500;
const NI_TZ = 'America/Managua';

/**
 * Procesa el fan-out de notificaciones a los seguidores de un profesional POR
 * LOTES: pagina seguidores (keyset por id), inserta las notificaciones in-app en
 * bloque y envía los push del lote. Corre en background (BullMQ), con reintentos.
 */
@Processor('notifications')
export class FollowersFanoutProcessor extends WorkerHost {
  private readonly logger = new Logger(FollowersFanoutProcessor.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    private readonly pushService: PushService,
    private readonly notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<FanoutJob | BookingJob>): Promise<void> {
    switch (job.name) {
      case 'promo-followers': {
        const data = job.data as FanoutJob;
        await this.fanout(data, {
          type: NotificationType.PROMO,
          prefColumn: 'allow_promos',
          copy: (proName, svc) => ({
            title: `${proName} lanzó una promoción 🔥`,
            body: this.promoBody(svc),
          }),
        });
        // También a quienes GUARDARON el servicio (sin duplicar seguidores).
        await this.promoFavoritersFanout(data);
        return;
      }
      case 'new-service-followers':
        return this.fanout(job.data as FanoutJob, {
          type: NotificationType.SERVICE_NEW,
          prefColumn: 'allow_services',
          copy: (proName, svc) => ({
            title: `${proName} publicó un servicio nuevo`,
            body: this.newServiceBody(svc),
          }),
        });
      case 'pending-nudge':
        return this.pendingNudge(job.data as BookingJob);
      case 'booking-reminder':
        return this.bookingReminder(job.data as BookingJob);
      case 'review-reminder':
        return this.reviewReminder(job.data as BookingJob);
      case 'subscription-renewal-reminder':
        return this.renewalReminder(job.data as unknown as SubscriptionJob);
      default:
        this.logger.warn(`Job desconocido: ${job.name}`);
    }
  }

  /**
   * Promo → usuarios que GUARDARON el servicio en favoritos. Mismo esquema por
   * lotes que el fan-out de seguidores; excluye a quienes ya siguen al pro
   * (esos ya recibieron la notificación de seguidores) y respeta allow_promos.
   */
  private async promoFavoritersFanout(data: FanoutJob): Promise<void> {
    const svc = await this.serviceRepo.findOne({
      where: { id: Number(data.serviceId) },
    });
    if (!svc) return;

    const title = '¡Un servicio que guardó entró en promoción! 🔥';
    const description = this.promoBody(svc);

    let lastId = 0;
    let total = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const rows: { f_id: string; user_id: string; token: string | null }[] =
        await this.notifRepo.query(
          `SELECT f.id AS f_id, f.user_id AS user_id, u.expo_push_token AS token
             FROM user_favorites f
             JOIN users u ON u.id = f.user_id
             LEFT JOIN user_notification_settings s ON s.user_id = f.user_id
            WHERE f.service_id = $1
              AND f.id > $2
              AND COALESCE(s.allow_promos, true) = true
              AND NOT EXISTS (
                SELECT 1 FROM user_follows uf
                 WHERE uf.follower_id = f.user_id
                   AND uf.professional_id = $3
              )
            ORDER BY f.id ASC
            LIMIT $4`,
          [svc.id, lastId, Number(data.professionalId), DB_BATCH],
        );
      if (rows.length === 0) break;

      const notifications = rows.map((r) =>
        this.notifRepo.create({
          userId: Number(r.user_id),
          type: NotificationType.PROMO,
          title,
          description,
          redirectUuid: svc.uuid,
          isRead: false,
        }),
      );
      await this.notifRepo.insert(notifications);

      await this.pushService.sendToTokens(
        rows.map((r) => r.token),
        title,
        description,
        { type: NotificationType.PROMO, serviceUuid: svc.uuid },
      );

      total += rows.length;
      lastId = Number(rows[rows.length - 1].f_id);
      if (rows.length < DB_BATCH) break;
    }

    this.logger.log(
      `Fan-out PROMO (favoritos) servicio=${svc.uuid} → ${total} notificados`,
    );
  }

  /** Recordatorio: el plan Pro se renueva/vence pronto (si sigue vigente). */
  private async renewalReminder(data: SubscriptionJob): Promise<void> {
    const sub = await this.subscriptionRepo.findOne({
      where: { uuid: data.subscriptionUuid },
    });
    if (!sub?.currentPeriodEnd) return;
    // Sigue vigente y en el mismo ciclo que se agendó (si renovó antes, se omite).
    const active =
      sub.status === SubscriptionStatus.ACTIVE ||
      sub.status === SubscriptionStatus.TRIALING;
    if (!active) return;
    const endMs = new Date(sub.currentPeriodEnd).getTime();
    if (Math.abs(endMs - data.expectedEndMs) > 60_000) return;

    const when = new Date(sub.currentPeriodEnd).toLocaleDateString('es-NI', {
      timeZone: NI_TZ,
      day: 'numeric',
      month: 'long',
    });

    await this.notificationsService.notifyUser({
      userId: Number(sub.userId),
      type: NotificationType.SYSTEM,
      title: sub.cancelAtPeriodEnd
        ? `Su plan Pro vence el ${when} ⏳`
        : `Su plan Pro se renueva el ${when} 🔄`,
      description: sub.cancelAtPeriodEnd
        ? 'La renovación está desactivada: reactívela para no perder sus beneficios (aparecer primero, estadísticas y quién lo visita).'
        : 'Verifique su método de pago para que la renovación se procese sin problemas.',
    });
  }

  private loadBooking(uuid: string): Promise<Booking | null> {
    return this.bookingRepo.findOne({
      where: { uuid },
      relations: { client: true, professional: true, service: true, review: true },
    });
  }

  /** Nudge: la solicitud sigue pendiente → recordar al profesional. */
  private async pendingNudge(data: BookingJob): Promise<void> {
    const booking = await this.loadBooking(data.bookingUuid);
    if (!booking || booking.status !== BookingStatus.PENDING) return;

    const clientName = booking.client
      ? `${booking.client.firstname} ${booking.client.lastname}`.trim()
      : 'Un cliente';
    await this.notificationsService.notifyUser({
      userId: booking.professionalId,
      type: NotificationType.BOOKING,
      title: `⏳ ${clientName} sigue esperando su respuesta`,
      description: `"${booking.service?.title ?? booking.title}" está pendiente. Respóndale antes de que busque a otro profesional.`,
      redirectUuid: booking.uuid,
    });
  }

  /** Recordatorio de cita → a cliente y profesional (si sigue vigente). */
  private async bookingReminder(data: BookingJob): Promise<void> {
    const booking = await this.loadBooking(data.bookingUuid);
    if (!booking || booking.status !== BookingStatus.ACCEPTED) return;
    // Si la cita se reprogramó después de agendar el recordatorio, se omite.
    const scheduledMs = new Date(booking.scheduledAt).getTime();
    if (data.expectedAtMs && Math.abs(scheduledMs - data.expectedAtMs) > 60_000)
      return;

    const serviceTitle = booking.service?.title ?? booking.title;
    const when = new Date(booking.scheduledAt).toLocaleString('es-NI', {
      timeZone: NI_TZ,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: 'numeric',
      minute: '2-digit',
    });
    const proName = booking.professional
      ? `${booking.professional.firstname} ${booking.professional.lastname}`.trim()
      : 'el profesional';
    const clientName = booking.client
      ? `${booking.client.firstname} ${booking.client.lastname}`.trim()
      : 'el cliente';

    await this.notificationsService.notifyUser({
      userId: booking.clientId,
      type: NotificationType.BOOKING,
      title: 'Recordatorio de cita 📅',
      description: `"${serviceTitle}" con ${proName} · ${when}. Tenga listo el PIN de inicio.`,
      redirectUuid: booking.uuid,
    });
    await this.notificationsService.notifyUser({
      userId: booking.professionalId,
      type: NotificationType.BOOKING,
      title: 'Recordatorio de cita 📅',
      description: `"${serviceTitle}" con ${clientName} · ${when}.`,
      redirectUuid: booking.uuid,
    });
  }

  /** Recordatorio de calificar: 24h después de completar, si no hay reseña. */
  private async reviewReminder(data: BookingJob): Promise<void> {
    const booking = await this.loadBooking(data.bookingUuid);
    if (!booking || booking.status !== BookingStatus.COMPLETED) return;
    if (booking.review) return; // ya calificó

    const proName = booking.professional
      ? `${booking.professional.firstname} ${booking.professional.lastname}`.trim()
      : 'el profesional';
    await this.notificationsService.notifyUser({
      userId: booking.clientId,
      type: NotificationType.BOOKING,
      title: `¿Cómo le fue con ${proName}? ⭐`,
      description: `Califique "${booking.service?.title ?? booking.title}": su reseña ayuda a otros clientes a elegir bien.`,
      redirectUuid: booking.uuid,
    });
  }

  private cordoba(n: number): string {
    return `C$${Math.round(Number(n)).toLocaleString('es-NI')}`;
  }

  /** Cuerpo de la notificación de promo: servicio, precios, % y vigencia. */
  private promoBody(svc: Service): string {
    const parts: string[] = [svc.title];
    if (svc.basePrice != null && svc.promoPrice != null) {
      const off = Math.round(
        (1 - Number(svc.promoPrice) / Number(svc.basePrice)) * 100,
      );
      parts.push(
        `de ${this.cordoba(svc.basePrice)} a ${this.cordoba(svc.promoPrice)} (−${off}%)`,
      );
    }
    if (svc.promoEndAt) {
      const until = new Date(svc.promoEndAt).toLocaleDateString('es-NI', {
        day: 'numeric',
        month: 'long',
      });
      parts.push(`válida hasta el ${until}`);
    }
    return parts.join(' · ');
  }

  /** Cuerpo de la notificación de servicio nuevo: título y precio de partida. */
  private newServiceBody(svc: Service): string {
    if (svc.basePrice != null) {
      return `${svc.title} · desde ${this.cordoba(svc.basePrice)}`;
    }
    return `${svc.title} · precio a convenir`;
  }

  private async fanout(
    data: FanoutJob,
    opts: {
      type: NotificationType;
      prefColumn: 'allow_promos' | 'allow_services';
      copy: (proName: string, svc: Service) => { title: string; body: string };
    },
  ): Promise<void> {
    const pro = await this.userRepo.findOne({
      where: { id: Number(data.professionalId) },
    });
    const svc = await this.serviceRepo.findOne({
      where: { id: Number(data.serviceId) },
    });
    if (!pro || !svc) return;

    const proName = `${pro.firstname} ${pro.lastname}`.trim();
    const { title, body: description } = opts.copy(proName, svc);

    let lastId = 0;
    let total = 0;
    // Pagina seguidores por keyset (uf.id) respetando la preferencia del
    // seguidor; `prefColumn` es un valor interno controlado (no input).
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const rows: { uf_id: string; follower_id: string; token: string | null }[] =
        await this.notifRepo.query(
          `SELECT uf.id AS uf_id, uf.follower_id AS follower_id, u.expo_push_token AS token
             FROM user_follows uf
             JOIN users u ON u.id = uf.follower_id
             LEFT JOIN user_notification_settings s ON s.user_id = uf.follower_id
            WHERE uf.professional_id = $1
              AND uf.id > $2
              AND COALESCE(s.${opts.prefColumn}, true) = true
            ORDER BY uf.id ASC
            LIMIT $3`,
          [Number(data.professionalId), lastId, DB_BATCH],
        );
      if (rows.length === 0) break;

      const notifications = rows.map((r) =>
        this.notifRepo.create({
          userId: Number(r.follower_id),
          type: opts.type,
          title,
          description,
          redirectUuid: svc.uuid,
          isRead: false,
        }),
      );
      await this.notifRepo.insert(notifications);

      await this.pushService.sendToTokens(
        rows.map((r) => r.token),
        title,
        description,
        { type: opts.type, serviceUuid: svc.uuid },
      );

      total += rows.length;
      lastId = Number(rows[rows.length - 1].uf_id);
      if (rows.length < DB_BATCH) break;
    }

    this.logger.log(
      `Fan-out ${opts.type} servicio=${svc.uuid} → ${total} seguidores notificados`,
    );
  }
}
