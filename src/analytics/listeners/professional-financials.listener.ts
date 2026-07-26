import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsProfessionalFinancial } from '../entities/analytics-professional-financial.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { User } from '../../users/entities/user.entity';
import { BookingStatus } from '../../utils/enums';

const NIO_TO_USD_RATE = 0.027;

export interface BookingUpdatedPayload {
  uuid: string;
  status?: BookingStatus;
}

@Injectable()
export class ProfessionalFinancialsListener {
  constructor(
    @InjectRepository(AnalyticsProfessionalFinancial)
    private readonly financialRepo: Repository<AnalyticsProfessionalFinancial>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  @OnEvent('booking.updated', { async: true })
  async handleBookingUpdated(payload: BookingUpdatedPayload) {
    if (
      payload.status === BookingStatus.COMPLETED ||
      payload.status === BookingStatus.CANCELLED
    ) {
      await this.recalculateForBooking(payload.uuid);
    }
  }

  // ─── Lógica de Recalculo por Profesional ──────────────────────────────────

  private async recalculateForBooking(bookingUuid: string): Promise<void> {
    try {
      const booking = await this.bookingRepo.findOne({
        where: { uuid: bookingUuid },
        relations: { professional: true },
      });

      if (!booking?.professional) return;

      const professional = booking.professional;

      // 1. Calcular ingresos totales acumulados
      const allCompleted = await this.bookingRepo
        .createQueryBuilder('b')
        .where('b.professional_id = :id', { id: professional.id })
        .andWhere('b.status = :status', { status: BookingStatus.COMPLETED })
        .andWhere('b.total_price IS NOT NULL')
        .select('SUM(b.total_price)', 'total')
        .getRawOne<{ total: string }>();

      const totalEarnedNio = Number(allCompleted?.total ?? 0);
      const totalEarnedUsd = Number(
        (totalEarnedNio * NIO_TO_USD_RATE).toFixed(2),
      );

      // 2. Contar jobs completados y cancelados (acumulado)
      const jobsCompletedCount = await this.bookingRepo.count({
        where: {
          professional: { id: professional.id },
          status: BookingStatus.COMPLETED,
        },
      });
      const jobsCancelledCount = await this.bookingRepo.count({
        where: {
          professional: { id: professional.id },
          status: BookingStatus.CANCELLED,
        },
      });

      // 3. Contar jobs completados en el mes actual
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const monthlyCompletedJobsCount = await this.bookingRepo
        .createQueryBuilder('b')
        .where('b.professional_id = :id', { id: professional.id })
        .andWhere('b.status = :status', { status: BookingStatus.COMPLETED })
        .andWhere('b.updatedAt >= :startOfMonth', { startOfMonth })
        .getCount();

      // 3b. Dinero cobrado este mes (COMPLETED del mes) y por cobrar (activas).
      const earnedMonthRow = await this.bookingRepo
        .createQueryBuilder('b')
        .where('b.professional_id = :id', { id: professional.id })
        .andWhere('b.status = :status', { status: BookingStatus.COMPLETED })
        .andWhere('b.updatedAt >= :startOfMonth', { startOfMonth })
        .andWhere('b.total_price IS NOT NULL')
        .select('SUM(b.total_price)', 'total')
        .getRawOne<{ total: string }>();
      const earnedThisMonthNio = Number(earnedMonthRow?.total ?? 0);

      const pendingRow = await this.bookingRepo
        .createQueryBuilder('b')
        .where('b.professional_id = :id', { id: professional.id })
        .andWhere('b.status IN (:...statuses)', {
          statuses: [
            BookingStatus.ACCEPTED,
            BookingStatus.ON_THE_WAY,
            BookingStatus.IN_PROGRESS,
          ],
        })
        .andWhere('b.total_price IS NOT NULL')
        .select('SUM(b.total_price)', 'total')
        .getRawOne<{ total: string }>();
      const pendingEarningsNio = Number(pendingRow?.total ?? 0);

      // 4. Upsert
      let row = await this.financialRepo.findOne({
        where: { professionalId: professional.id as any },
      });

      if (row) {
        row.totalEarnedNio = totalEarnedNio;
        row.totalEarnedUsd = totalEarnedUsd;
        row.jobsCompletedCount = jobsCompletedCount;
        row.jobsCancelledCount = jobsCancelledCount;
        row.monthlyCompletedJobsCount = monthlyCompletedJobsCount;
        row.earnedThisMonthNio = earnedThisMonthNio;
        row.pendingEarningsNio = pendingEarningsNio;
        row.lastWorkCompletedAt =
          booking.status === BookingStatus.COMPLETED
            ? new Date()
            : row.lastWorkCompletedAt;
        await this.financialRepo.save(row);
      } else {
        const newRow = this.financialRepo.create({
          professionalId: professional.id,
          professional,
          totalEarnedNio,
          totalEarnedUsd,
          jobsCompletedCount,
          jobsCancelledCount,
          monthlyCompletedJobsCount,
          earnedThisMonthNio,
          pendingEarningsNio,
          lastWorkCompletedAt:
            booking.status === BookingStatus.COMPLETED ? new Date() : undefined,
        });
        await this.financialRepo.save(newRow);
      }

      console.log(
        `Financiero profesional actualizado para: "${professional.firstname} ${professional.lastname}" — Total: ${totalEarnedNio} NIO`,
      );
    } catch (error) {
      console.error('Error al actualizar financiero profesional:', error);
    }
  }
}
