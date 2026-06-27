import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsProfessionalConversion } from '../entities/analytics-professional-conversion.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { User } from '../../users/entities/user.entity';
import { BookingStatus } from '../../../utils/enums';

export interface ConversationCreatedPayload {
  uuid: string;
}

export interface BookingUpdatedPayload {
  uuid: string;
  status?: BookingStatus;
}

@Injectable()
export class ProfessionalConversionListener {
  constructor(
    @InjectRepository(AnalyticsProfessionalConversion)
    private readonly conversionRepo: Repository<AnalyticsProfessionalConversion>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  /**
   * Cuando se crea una conversación (chat), recalculamos la conversión
   * del profesional involucrado en la conversación.
   */
  @OnEvent('conversation.created', { async: true })
  async handleConversationCreated(payload: ConversationCreatedPayload) {
    const conversation = await this.conversationRepo.findOne({
      where: { uuid: payload.uuid },
      relations: { professional: true },
    });
    if (!conversation?.professional) return;
    await this.recalculateForProfessional(conversation.professional.uuid);
  }

  /**
   * Cuando un booking se completa, se cuenta como conversión exitosa (chat→booking).
   */
  @OnEvent('booking.updated', { async: true })
  async handleBookingUpdated(payload: BookingUpdatedPayload) {
    if (payload.status === BookingStatus.COMPLETED) {
      const booking = await this.bookingRepo.findOne({
        where: { uuid: payload.uuid },
        relations: { professional: true },
      });
      if (!booking?.professional) return;
      await this.recalculateForProfessional(booking.professional.uuid);
    }
  }

  // ─── Lógica de Recalculo por Profesional ──────────────────────────────────

  private async recalculateForProfessional(
    professionalUuid: string,
  ): Promise<void> {
    try {
      const professional = await this.userRepo.findOne({
        where: { uuid: professionalUuid },
      });
      if (!professional) return;

      // 1. Chats abiertos = conversaciones donde este usuario es el profesional
      const chatsOpenedCount = await this.conversationRepo.count({
        where: { professional: { id: professional.id } },
      });

      // 2. Bookings completados del profesional (conversiones exitosas)
      const offersAcceptedCount = await this.bookingRepo.count({
        where: {
          professional: { id: professional.id },
          status: BookingStatus.COMPLETED,
        },
      });

      // 3. Tasa de conversión: bookings completados / chats abiertos * 100
      const chatToBookingRate =
        chatsOpenedCount > 0
          ? Number(((offersAcceptedCount / chatsOpenedCount) * 100).toFixed(2))
          : 0;

      // 4. Fecha de la última conversación
      const lastConversation = await this.conversationRepo.findOne({
        where: { professional: { id: professional.id } },
        order: { createdAt: 'DESC' },
      });

      // 5. Upsert
      let row = await this.conversionRepo.findOne({
        where: { professionalId: professional.id as any },
      });

      if (row) {
        row.chatsOpenedCount = chatsOpenedCount;
        row.offersAcceptedCount = offersAcceptedCount;
        row.chatToBookingRate = chatToBookingRate;
        row.lastNegotiationAt =
          lastConversation?.createdAt ?? row.lastNegotiationAt;
        await this.conversionRepo.save(row);
      } else {
        const newRow = this.conversionRepo.create({
          professionalId: professional.id,
          professional,
          chatsOpenedCount,
          offersSentCount: 0,
          offersRejectedCount: 0,
          offersAcceptedCount,
          chatToBookingRate,
          lastNegotiationAt: lastConversation?.createdAt ?? undefined,
        });
        await this.conversionRepo.save(newRow);
      }

      console.log(
        `Conversión profesional actualizada para: "${professional.firstname} ${professional.lastname}" — Tasa: ${chatToBookingRate}%`,
      );
    } catch (error) {
      console.error('Error al actualizar conversión profesional:', error);
    }
  }
}
