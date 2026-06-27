import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsProfessionalReputation } from '../entities/analytics-professional-reputation.entity';
import { Review } from '../../bookings/entities/review.entity';
import { User } from '../../users/entities/user.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus } from '../../../utils/enums';

export interface ReviewCreatedPayload {
  professionalUuid: string;
}

@Injectable()
export class ProfessionalReputationListener {
  constructor(
    @InjectRepository(AnalyticsProfessionalReputation)
    private readonly reputationRepo: Repository<AnalyticsProfessionalReputation>,
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  @OnEvent('review.created', { async: true })
  async handleReviewCreated(payload: ReviewCreatedPayload) {
    await this.recalculateForProfessional(payload.professionalUuid);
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

      // 1. Obtener todas las reseñas del profesional
      const reviews = await this.reviewRepo.find({
        where: { professional: { id: professional.id } },
      });

      const totalReviewsCount = reviews.length;
      const avgRating =
        totalReviewsCount > 0
          ? Number(
              (
                reviews.reduce((sum, r) => sum + r.rating, 0) /
                totalReviewsCount
              ).toFixed(2),
            )
          : 0;
      const fiveStarCount = reviews.filter((r) => r.rating === 5).length;

      // 2. Calcular el servicio más rentable (mayor suma de totalPrice en bookings COMPLETED)
      const profitableResult = await this.bookingRepo
        .createQueryBuilder('b')
        .leftJoin('b.service', 'service')
        .where('b.professional_id = :id', { id: professional.id })
        .andWhere('b.status = :status', { status: BookingStatus.COMPLETED })
        .andWhere('b.total_price IS NOT NULL')
        .andWhere('b.service_id IS NOT NULL')
        .select('service.id', 'serviceId')
        .addSelect('service.title', 'serviceName')
        .addSelect('SUM(b.total_price)', 'totalRevenue')
        .groupBy('service.id')
        .addGroupBy('service.title')
        .orderBy('totalRevenue', 'DESC')
        .limit(1)
        .getRawOne<{
          serviceId: string;
          serviceName: string;
          totalRevenue: string;
        }>();

      // 3. Upsert de la fila para este profesional
      let row = await this.reputationRepo.findOne({
        where: { professionalId: professional.id as any },
      });

      if (row) {
        row.avgRating = avgRating;
        row.totalReviewsCount = totalReviewsCount;
        row.fiveStarCount = fiveStarCount;
        row.mostProfitableServiceId = profitableResult
          ? Number(profitableResult.serviceId)
          : undefined;
        row.mostProfitableServiceName =
          profitableResult?.serviceName ?? undefined;
        await this.reputationRepo.save(row);
      } else {
        const newRow = this.reputationRepo.create({
          professionalId: professional.id,
          professional,
          avgRating,
          totalReviewsCount,
          fiveStarCount,
          mostProfitableServiceId: profitableResult
            ? Number(profitableResult.serviceId)
            : undefined,
          mostProfitableServiceName: profitableResult?.serviceName ?? undefined,
        });
        await this.reputationRepo.save(newRow);
      }

      console.log(
        `Reputación profesional actualizada para: "${professional.firstname} ${professional.lastname}" — Avg: ${avgRating}⭐`,
      );
    } catch (error) {
      console.error('Error al actualizar reputación profesional:', error);
    }
  }
}
