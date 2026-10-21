import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';

import { Notification } from '../entities/notification.entity';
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
 * Procesa en background (BullMQ) las notificaciones diferidas o masivas:
 * promos a quienes guardaron el servicio en favoritos (fan-out POR LOTES:
 * keyset por id, insert en bloque, push por lote) y los recordatorios de
 * reservas/suscripción. Con reintentos.
 */
@Processor('notifications')
export class NotificationsFanoutProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsFanoutProcessor.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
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
      case 'promo-favoriters':
        return this.promoFavoritersFanout(job.data as FanoutJob);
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
   * Promo → usuarios que GUARDARON el servicio en favoritos, por lotes
   * (pagina por keyset f.id, inserta in-app en bloque y envía los push del
   * lote). Respeta la preferencia allow_promos.
   */
  private async promoFavoritersFanout(data: FanoutJob): Promise<void> {
    const promotedService = await this.serviceRepo.findOne({
      where: { id: Number(data.serviceId) },
    });
    if (!promotedService) return;

    const title = '¡Un servicio que guardó entró en promoción! 🔥';
    const description = this.promoBody(promotedService);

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
            ORDER BY f.id ASC
            LIMIT $3`,
          [promotedService.id, lastId, DB_BATCH],
        );
      if (rows.length === 0) break;

      const notifications = rows.map((r) =>
        this.notifRepo.create({
          userId: Number(r.user_id),
          type: NotificationType.PROMO,
          title,
          description,
          redirectUuid: promotedService.uuid,
          isRead: false,
        }),
      );
      await this.notifRepo.insert(notifications);

      await this.pushService.sendToTokens(
        rows.map((r) => r.token),
        title,
        description,
        { type: NotificationType.PROMO, serviceUuid: promotedService.uuid },
      );

      total += rows.length;
      lastId = Number(rows[rows.length - 1].f_id);
      if (rows.length < DB_BATCH) break;
    }

    this.logger.log(
      `Fan-out PROMO (favoritos) servicio=${promotedService.uuid} → ${total} notificados`,
    );
  }

  /** Recordatorio: el plan Pro se renueva/vence pronto (si sigue vigente). */
  private async renewalReminder(data: SubscriptionJob): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { uuid: data.subscriptionUuid },
    });
    if (!subscription?.currentPeriodEnd) return;
    // Sigue vigente y en el mismo ciclo que se agendó (si renovó antes, se omite).
    const active =
      subscription.status === SubscriptionStatus.ACTIVE ||
      subscription.status === SubscriptionStatus.TRIALING;
    if (!active) return;
    const endMs = new Date(subscription.currentPeriodEnd).getTime();
    if (Math.abs(endMs - data.expectedEndMs) > 60_000) return;

    const when = new Date(subscription.currentPeriodEnd).toLocaleDateString(
      'es-NI',
      {
        timeZone: NI_TZ,
        day: 'numeric',
        month: 'long',
      },
    );

    await this.notificationsService.notifyUser({
      userId: Number(subscription.userId),
      type: NotificationType.SYSTEM,
      title: subscription.cancelAtPeriodEnd
        ? `Su plan Pro vence el ${when} ⏳`
        : `Su plan Pro se renueva el ${when} 🔄`,
      description: subscription.cancelAtPeriodEnd
        ? 'La renovación está desactivada: reactívela para no perder sus beneficios (aparecer primero, estadísticas y quién lo visita).'
        : 'Verifique su método de pago para que la renovación se procese sin problemas.',
    });
  }

  private loadBooking(uuid: string): Promise<Booking | null> {
    return this.bookingRepo.findOne({
      where: { uuid },
      relations: {
        client: true,
        professional: true,
        service: true,
        review: true,
      },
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

  private cordoba(amount: number): string {
    return `C$${Math.round(Number(amount)).toLocaleString('es-NI')}`;
  }

  /** Cuerpo de la notificación de promo: servicio, precios, % y vigencia. */
  private promoBody(promotedService: Service): string {
    const parts: string[] = [promotedService.title];
    if (
      promotedService.basePrice != null &&
      promotedService.promoPrice != null
    ) {
      const discountPercent = Math.round(
        (1 -
          Number(promotedService.promoPrice) /
            Number(promotedService.basePrice)) *
          100,
      );
      parts.push(
        `de ${this.cordoba(promotedService.basePrice)} a ${this.cordoba(promotedService.promoPrice)} (−${discountPercent}%)`,
      );
    }
    if (promotedService.promoEndAt) {
      const until = new Date(promotedService.promoEndAt).toLocaleDateString(
        'es-NI',
        {
          day: 'numeric',
          month: 'long',
        },
      );
      parts.push(`válida hasta el ${until}`);
    }
    return parts.join(' · ');
  }
}
