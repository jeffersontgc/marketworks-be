import { Injectable } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Conversation } from '../entities/conversation.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus } from '../../utils/enums';

interface BookingUpdatedPayload {
  uuid: string;
  status?: BookingStatus;
}

/**
 * Cierra el chat (isClosed) cuando la reserva llega a un estado final
 * (completada o cancelada). Una conversación cerrada no acepta más mensajes.
 */
@Injectable()
export class BookingClosureListener {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent('booking.updated')
  async handleBookingUpdated(payload: BookingUpdatedPayload): Promise<void> {
    if (
      payload?.status !== BookingStatus.COMPLETED &&
      payload?.status !== BookingStatus.CANCELLED
    ) {
      return;
    }
    const booking = await this.bookingRepo.findOne({
      where: { uuid: payload.uuid },
    });
    if (!booking) return;

    await this.conversationRepo.update(
      { bookingId: booking.id },
      { isClosed: true },
    );
    // Avisa al chat abierto (socket) para que bloquee el input al instante.
    const conversation = await this.conversationRepo.findOne({
      where: { bookingId: booking.id },
      select: { uuid: true },
    });
    if (conversation) {
      this.eventEmitter.emit('conversation.updated', {
        conversationUuid: conversation.uuid,
        isClosed: true,
      });
    }
  }
}
