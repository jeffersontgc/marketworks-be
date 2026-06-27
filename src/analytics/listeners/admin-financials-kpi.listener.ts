import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsAdminFinancialsKpi } from '../entities/analytics-admin-financials-kpi.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Work } from '../../works/entities/work.entity';
import { BookingStatus } from '../../../utils/enums';

// Ratio de conversión de referencia NIO -> USD
const NIO_TO_USD_RATE = 0.027;

@Injectable()
export class AdminFinancialsKpiListener {
  constructor(
    @InjectRepository(AnalyticsAdminFinancialsKpi)
    private readonly financialsRepo: Repository<AnalyticsAdminFinancialsKpi>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Work)
    private readonly workRepo: Repository<Work>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  /**
   * Se dispara cuando un booking es creado o su estado cambia.
   * Solo recalculamos cuando la transición es hacia COMPLETED,
   * ya que ese es el único estado que genera ingresos reales.
   */
  @OnEvent('booking.updated', { async: true })
  async handleBookingUpdated(payload: {
    uuid: string;
    status?: BookingStatus;
  }) {
    if (payload.status === BookingStatus.COMPLETED) {
      await this.recalculateForBooking(payload.uuid);
    }
  }

  // ─── Lógica de Recalculo por Oficio ───────────────────────────────────────

  private async recalculateForBooking(bookingUuid: string): Promise<void> {
    try {
      // 1. Obtener el booking completado con su profesional y tipo de oficio
      const booking = await this.bookingRepo.findOne({
        where: { uuid: bookingUuid },
        relations: {
          professional: { workType: true },
        },
      });

      if (!booking || booking.status !== BookingStatus.COMPLETED) return;

      const workType = booking.professional?.workType ?? null;

      // 2. Buscar todos los bookings completados del mismo tipo de oficio
      const query = this.bookingRepo
        .createQueryBuilder('b')
        .leftJoin('b.professional', 'pro')
        .leftJoin('pro.workType', 'work')
        .where('b.status = :status', { status: BookingStatus.COMPLETED })
        .andWhere('b.total_price IS NOT NULL');

      if (workType) {
        query.andWhere('work.id = :workId', { workId: workType.id });
      } else {
        query.andWhere('pro.work_type_id IS NULL');
      }

      const completedBookings = await query
        .select(['b.total_price as price'])
        .getRawMany<{ price: string }>();

      const totalJobs = completedBookings.length;
      const totalRevenueNio = completedBookings.reduce(
        (sum, b) => sum + parseFloat(b.price ?? '0'),
        0,
      );
      const totalRevenueUsd = Number(
        (totalRevenueNio * NIO_TO_USD_RATE).toFixed(2),
      );
      const averageBookingPrice =
        totalJobs > 0 ? Number((totalRevenueNio / totalJobs).toFixed(2)) : 0;

      // 3. Upsert de la fila para este tipo de oficio
      const kpiRow = workType
        ? await this.financialsRepo.findOne({
            where: { workTypeId: workType.id as any },
          })
        : await this.financialsRepo.findOne({
            where: { workTypeId: undefined as any },
          });

      if (kpiRow) {
        kpiRow.totalRevenueNio = totalRevenueNio;
        kpiRow.totalRevenueUsd = totalRevenueUsd;
        kpiRow.averageBookingPrice = averageBookingPrice;
        kpiRow.totalCompletedJobs = totalJobs;
        kpiRow.lastTransactionAt = new Date();
        await this.financialsRepo.save(kpiRow);
      } else {
        const newRow = this.financialsRepo.create({
          workTypeId: workType?.id,
          workName: workType?.name ?? 'Sin categoría',
          workType: workType ?? undefined,
          totalRevenueNio,
          totalRevenueUsd,
          averageBookingPrice,
          totalCompletedJobs: totalJobs,
          lastTransactionAt: new Date(),
        });
        await this.financialsRepo.save(newRow);
      }

      console.log(
        `KPI Financiero Admin actualizado para oficio: "${workType?.name ?? 'Sin categoría'}" — Total: ${totalRevenueNio} NIO`,
      );
    } catch (error) {
      console.error('Error al actualizar KPI Financiero Admin:', error);
    }
  }
}
