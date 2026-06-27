import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AnalyticsAdminSubscriptionsKpi } from '../entities/analytics-admin-subscriptions-kpi.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { SubscriptionInvoice } from '../../subscriptions/entities/subscription-invoice.entity';
import { SubscriptionStatus } from '../../../utils/enums';

export interface SubscriptionEventPayload {
  uuid: string;
  status?: SubscriptionStatus;
}

@Injectable()
export class AdminSubscriptionsKpiListener {
  constructor(
    @InjectRepository(AnalyticsAdminSubscriptionsKpi)
    private readonly kpiRepo: Repository<AnalyticsAdminSubscriptionsKpi>,
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
  ) {}

  // ─── Eventos del Sistema ───────────────────────────────────────────────────

  @OnEvent('subscription.created', { async: true })
  @OnEvent('subscription.updated', { async: true })
  async handleSubscriptionChange(_payload: SubscriptionEventPayload) {
    await this.recalculate();
  }

  // ─── Lógica de Recalculo Global ────────────────────────────────────────────

  private async recalculate(): Promise<void> {
    try {
      // 1. Contar suscriptores por estado
      const totalActiveSubscribers = await this.subRepo.count({
        where: { status: SubscriptionStatus.ACTIVE },
      });
      const totalPastDueSubscribers = await this.subRepo.count({
        where: { status: SubscriptionStatus.PAST_DOUE },
      });
      const totalCancelledSubscribers = await this.subRepo.count({
        where: { status: SubscriptionStatus.CANCELED },
      });

      // 2. Calcular total cobrado (suma de todas las facturas pagadas)
      const invoiceResult = await this.invoiceRepo
        .createQueryBuilder('inv')
        .where('inv.paid_at IS NOT NULL')
        .select('SUM(inv.amount)', 'totalCollected')
        .getRawOne<{ totalCollected: string }>();

      const totalCollectedUsd = Number(invoiceResult?.totalCollected ?? 0);

      // 3. MRR: suma de facturas del mes actual
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const mrrResult = await this.invoiceRepo
        .createQueryBuilder('inv')
        .where('inv.paid_at >= :startOfMonth', { startOfMonth })
        .andWhere('inv.paid_at IS NOT NULL')
        .select('SUM(inv.amount)', 'mrr')
        .getRawOne<{ mrr: string }>();

      const monthlyRecurringRevenue = Number(mrrResult?.mrr ?? 0);

      // 4. Upsert fila única global
      let kpi = await this.kpiRepo.findOne({ where: {}, order: { id: 'ASC' } });

      if (kpi) {
        kpi.totalActiveSubscribers = totalActiveSubscribers;
        kpi.totalPastDueSubscribers = totalPastDueSubscribers;
        kpi.totalCancelledSubscribers = totalCancelledSubscribers;
        kpi.monthlyRecurringRevenue = monthlyRecurringRevenue;
        kpi.totalCollectedUsd = totalCollectedUsd;
        await this.kpiRepo.save(kpi);
      } else {
        const newRow = this.kpiRepo.create({
          totalActiveSubscribers,
          totalPastDueSubscribers,
          totalCancelledSubscribers,
          monthlyRecurringRevenue,
          totalCollectedUsd,
        });
        await this.kpiRepo.save(newRow);
      }

      console.log(
        `KPI Suscripciones Admin actualizado — Activos: ${totalActiveSubscribers} | MRR: $${monthlyRecurringRevenue}`,
      );
    } catch (error) {
      console.error('Error al actualizar KPI de Suscripciones Admin:', error);
    }
  }
}
