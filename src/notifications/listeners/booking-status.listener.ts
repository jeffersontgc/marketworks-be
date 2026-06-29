import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { Notification } from '../entities/notification.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus, NotificationType } from '../../utils/enums';

interface BookingUpdatedPayload {
  uuid: string;
  status?: BookingStatus;
}

/**
 * Notifica al CLIENTE cuando el profesional cambia el estado de su reserva.
 * Solo para: Aceptada, En camino y Completada.
 */
@Injectable()
export class BookingStatusListener {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
  ) {}

  private copyFor(
    status: BookingStatus,
    proName: string,
    serviceTitle: string,
  ): { title: string; description: string } | null {
    switch (status) {
      case BookingStatus.ACCEPTED:
        return {
          title: 'Reserva aceptada',
          description: `${proName} aceptó tu reserva de "${serviceTitle}".`,
        };
      case BookingStatus.ON_THE_WAY:
        return {
          title: 'El profesional va en camino',
          description: `${proName} va en camino para "${serviceTitle}".`,
        };
      case BookingStatus.COMPLETED:
        return {
          title: 'Trabajo completado',
          description: `${proName} marcó como completado "${serviceTitle}".`,
        };
      default:
        return null;
    }
  }

  @OnEvent('booking.updated')
  async handleBookingUpdated(payload: BookingUpdatedPayload): Promise<void> {
    if (!payload?.status) return;
    // Solo notificamos estos tres estados.
    const notifiable = [
      BookingStatus.ACCEPTED,
      BookingStatus.ON_THE_WAY,
      BookingStatus.COMPLETED,
    ];
    if (!notifiable.includes(payload.status)) return;

    const booking = await this.bookingRepo.findOne({
      where: { uuid: payload.uuid },
      relations: { professional: true, service: true },
    });
    if (!booking) return;

    const proName = booking.professional
      ? `${booking.professional.firstname} ${booking.professional.lastname}`
      : 'El profesional';
    const serviceTitle = booking.service?.title ?? booking.title;

    const copy = this.copyFor(payload.status, proName, serviceTitle);
    if (!copy) return;

    await this.notificationRepo.save(
      this.notificationRepo.create({
        uuid: uuidv4(),
        userId: booking.clientId,
        type: NotificationType.BOOKING,
        title: copy.title,
        description: copy.description,
        redirectUuid: booking.uuid,
      }),
    );
  }
}
