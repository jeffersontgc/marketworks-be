import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { Booking } from '../../bookings/entities/booking.entity';
import { NotificationsService } from '../services/notifications.service';
import {
  BookingCancellationReason,
  BookingStatus,
  NotificationType,
} from '../../utils/enums';
import { CANCELLATION_REASON_LABELS } from '../../bookings/policies/booking-transitions';

/** Hitos de trabajos completados que celebramos con el profesional. */
const MILESTONES = new Set([1, 5, 10, 25, 50, 100, 250, 500]);
const HOUR_MS = 60 * 60 * 1000;

interface BookingCreatedPayload {
  uuid: string;
}

interface BookingUpdatedPayload {
  uuid: string;
  status?: BookingStatus;
  /** Quién hizo el cambio (para notificar a la contraparte en cancelaciones). */
  actorUuid?: string;
  /** Motivo elegido al cancelar (se incluye en el aviso a la contraparte). */
  cancellationReason?: BookingCancellationReason;
}

const describeCancellationReason = (
  reason?: BookingCancellationReason,
): string => (reason ? ` Motivo: ${CANCELLATION_REASON_LABELS[reason]}.` : '');

interface ReviewCreatedPayload {
  professionalId: number;
  clientName: string;
  rating: number;
  bookingUuid: string;
}

/**
 * Notificaciones (in-app + push) del ciclo de vida de una reserva:
 * - Nueva solicitud → al PROFESIONAL.
 * - Aceptada / En camino / Completada → al CLIENTE.
 * - Cancelada → a la CONTRAPARTE de quien canceló.
 * - Reseña nueva → al PROFESIONAL (respeta su preferencia).
 */
@Injectable()
export class BookingStatusListener {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly notificationsService: NotificationsService,
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue,
  ) {}

  private loadBooking(uuid: string): Promise<Booking | null> {
    return this.bookingRepo.findOne({
      where: { uuid },
      relations: { professional: true, client: true, service: true },
    });
  }

  /** Nueva solicitud de contacto/contratación → notifica al profesional. */
  @OnEvent('booking.created')
  async handleBookingCreated(payload: BookingCreatedPayload): Promise<void> {
    const booking = await this.loadBooking(payload.uuid);
    if (!booking) return;

    const clientName = booking.client
      ? `${booking.client.firstname} ${booking.client.lastname}`.trim()
      : 'Un cliente';
    const serviceTitle = booking.service?.title ?? booking.title;
    const when = new Date(booking.scheduledAt).toLocaleDateString('es-NI', {
      day: 'numeric',
      month: 'long',
    });

    await this.notificationsService.notifyUser({
      userId: booking.professionalId,
      type: NotificationType.BOOKING,
      title: `${clientName} solicita sus servicios 💼`,
      description: `${serviceTitle} · para el ${when}. Responda rápido para cerrar el trabajo.`,
      redirectUuid: booking.uuid,
    });

    // Nudge diferido: si en 3 horas la solicitud sigue PENDIENTE, se le
    // recuerda al profesional (el job verifica el estado al ejecutarse).
    await this.notificationsQueue.add(
      'pending-nudge',
      { bookingUuid: booking.uuid },
      { delay: 3 * HOUR_MS, jobId: `nudge-${booking.uuid}` },
    );
  }

  @OnEvent('booking.updated')
  async handleBookingUpdated(payload: BookingUpdatedPayload): Promise<void> {
    if (!payload?.status) return;
    const booking = await this.loadBooking(payload.uuid);
    if (!booking) return;

    const proName = booking.professional
      ? `${booking.professional.firstname} ${booking.professional.lastname}`.trim()
      : 'El profesional';
    const serviceTitle = booking.service?.title ?? booking.title;

    switch (payload.status) {
      case BookingStatus.ACCEPTED: {
        await this.notificationsService.notifyUser({
          userId: booking.clientId,
          type: NotificationType.BOOKING,
          title: 'Reserva aceptada ✅',
          description: `${proName} aceptó su reserva de "${serviceTitle}". Tenga listo el PIN de inicio.`,
          redirectUuid: booking.uuid,
        });
        // Recordatorio de cita: 24h antes (o 2h antes si falta menos de un
        // día). El job re-verifica estado y fecha al ejecutarse.
        const scheduledMs = new Date(booking.scheduledAt).getTime();
        let remindAt = scheduledMs - 24 * HOUR_MS;
        if (remindAt <= Date.now()) remindAt = scheduledMs - 2 * HOUR_MS;
        if (remindAt > Date.now()) {
          await this.notificationsQueue.add(
            'booking-reminder',
            { bookingUuid: booking.uuid, expectedAtMs: scheduledMs },
            {
              delay: remindAt - Date.now(),
              jobId: `reminder-${booking.uuid}-${scheduledMs}`,
            },
          );
        }
        return;
      }

      case BookingStatus.ON_THE_WAY:
        return this.notificationsService.notifyUser({
          userId: booking.clientId,
          type: NotificationType.BOOKING,
          title: `${proName} va en camino 🚗`,
          description: `Cuando llegue, déle el PIN de la reserva para que pueda iniciar el trabajo. Lo encuentra en el detalle de su reserva.`,
          redirectUuid: booking.uuid,
        });

      case BookingStatus.COMPLETED: {
        await this.notificationsService.notifyUser({
          userId: booking.clientId,
          type: NotificationType.BOOKING,
          title: 'Trabajo finalizado 🎉',
          description: `${proName} finalizó el trabajo de "${serviceTitle}". Califique su experiencia: su reseña ayuda a otros clientes.`,
          redirectUuid: booking.uuid,
        });

        // Recordatorio de calificar: en 24h, si aún no dejó reseña.
        await this.notificationsQueue.add(
          'review-reminder',
          { bookingUuid: booking.uuid },
          { delay: 24 * HOUR_MS, jobId: `review-rem-${booking.uuid}` },
        );

        // Hito de trabajos completados → celebra con el profesional.
        const completedRows: { c: string }[] = await this.bookingRepo.query(
          `SELECT COUNT(*)::int AS c
             FROM bookings
            WHERE professional_id = $1 AND status = $2 AND "deletedAt" IS NULL`,
          [booking.professionalId, BookingStatus.COMPLETED],
        );
        const completed = Number(completedRows[0]?.c ?? 0);
        if (MILESTONES.has(completed)) {
          await this.notificationsService.notifyUser({
            userId: booking.professionalId,
            type: NotificationType.SYSTEM,
            title: `🏆 ¡Alcanzó ${completed} ${completed === 1 ? 'trabajo completado' : 'trabajos completados'}!`,
            description:
              completed === 1
                ? '¡Su primer trabajo en MarketWorks! Siga así: cada trabajo suma a su reputación.'
                : 'Su reputación crece con cada trabajo. ¡Felicidades!',
          });
        }
        return;
      }

      case BookingStatus.CANCELLED: {
        // Notifica a la contraparte de quien canceló. Sin actor conocido,
        // asumimos que canceló el profesional (flujo más común) → cliente.
        const cancelledByClient =
          payload.actorUuid != null &&
          payload.actorUuid === booking.client?.uuid;
        if (cancelledByClient) {
          const clientName = booking.client
            ? `${booking.client.firstname} ${booking.client.lastname}`.trim()
            : 'El cliente';
          return this.notificationsService.notifyUser({
            userId: booking.professionalId,
            type: NotificationType.BOOKING,
            title: 'Reserva cancelada',
            description: `${clientName} canceló la reserva de "${serviceTitle}".${describeCancellationReason(payload.cancellationReason)}`,
            redirectUuid: booking.uuid,
          });
        }
        return this.notificationsService.notifyUser({
          userId: booking.clientId,
          type: NotificationType.BOOKING,
          title: 'Reserva cancelada',
          description: `Su reserva de "${serviceTitle}" fue cancelada.${describeCancellationReason(payload.cancellationReason)} Puede buscar otro profesional en Explorar.`,
          redirectUuid: booking.uuid,
        });
      }

      default:
        return; // IN_PROGRESS no se notifica: el cliente está presente (PIN).
    }
  }

  /** Reseña nueva → notifica al profesional (respeta allow_reviews). */
  @OnEvent('review.created')
  async handleReviewCreated(payload: ReviewCreatedPayload): Promise<void> {
    if (!payload?.professionalId) return;
    const stars = '★'.repeat(Math.max(1, Math.min(5, payload.rating ?? 5)));
    await this.notificationsService.notifyUser({
      userId: payload.professionalId,
      type: NotificationType.REVIEW,
      title: `${payload.clientName} le dejó una reseña ${stars}`,
      description:
        payload.rating >= 4
          ? '¡Buen trabajo! Responda la reseña para cuidar su reputación.'
          : 'Léala y respóndala: una buena respuesta también suma reputación.',
      redirectUuid: payload.bookingUuid,
      pref: 'allow_reviews',
    });
  }
}
