import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { AnalyticsAdminMarketplaceHealth } from '../entities/analytics-admin-marketplace-health.entity';
import { BookingStatus } from '../../../utils/enums';

@Injectable()
export class MarketplaceHealthListener {
  constructor(
    @InjectRepository(AnalyticsAdminMarketplaceHealth)
    private readonly adminHealthRepo: Repository<AnalyticsAdminMarketplaceHealth>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  @OnEvent('user.created', { async: true })
  @OnEvent('user.deleted', { async: true })
  async handleUserChange() {
    await this.updateMarketplaceHealth();
  }

  @OnEvent('service.created', { async: true })
  @OnEvent('service.updated', { async: true })
  @OnEvent('service.deleted', { async: true })
  async handleServiceChange() {
    await this.updateMarketplaceHealth();
  }

  @OnEvent('conversation.created', { async: true })
  async handleConversationChange() {
    await this.updateMarketplaceHealth();
  }

  @OnEvent('booking.created', { async: true })
  @OnEvent('booking.updated', { async: true })
  async handleBookingChange() {
    await this.updateMarketplaceHealth();
  }

  // ─── Lógica de Recalculo Desnormalizado ────────────────────────────────────

  private async updateMarketplaceHealth(): Promise<void> {
    try {
      const totalUsers = await this.userRepo.count();
      const totalServices = await this.serviceRepo.count({
        where: { isActive: true },
      });
      const totalConversations = await this.conversationRepo.count();

      const totalBookingsPending = await this.bookingRepo.count({
        where: { status: BookingStatus.PENDING },
      });
      const totalBookingsCancelled = await this.bookingRepo.count({
        where: { status: BookingStatus.CANCELLED },
      });
      const totalBookingsCompleted = await this.bookingRepo.count({
        where: { status: BookingStatus.COMPLETED },
      });

      // La tasa de conversión es: reservas completadas / chats abiertos (conversaciones) * 100
      const conversionRate =
        totalConversations > 0
          ? Number(
              ((totalBookingsCompleted / totalConversations) * 100).toFixed(2),
            )
          : 0;

      // Buscar si ya existe la fila acumulada principal
      let health = await this.adminHealthRepo.findOne({
        where: {},
        order: { id: 'ASC' },
      });

      if (!health) {
        health = this.adminHealthRepo.create({
          totalRegisteredUsers: totalUsers,
          totalActiveServices: totalServices,
          totalChatsOpened: totalConversations,
          totalBookingsPending,
          totalBookingsCancelled,
          totalBookingsCompleted,
          conversionRate,
        });
      } else {
        health.totalRegisteredUsers = totalUsers;
        health.totalActiveServices = totalServices;
        health.totalChatsOpened = totalConversations;
        health.totalBookingsPending = totalBookingsPending;
        health.totalBookingsCancelled = totalBookingsCancelled;
        health.totalBookingsCompleted = totalBookingsCompleted;
        health.conversionRate = conversionRate;
      }

      await this.adminHealthRepo.save(health);
      console.log(
        'Métrica desnormalizada de Salud del Marketplace actualizada con éxito.',
      );
    } catch (error) {
      console.error(
        'Error al actualizar la salud del marketplace en Analytics:',
        error,
      );
    }
  }
}
