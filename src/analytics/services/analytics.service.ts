import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { SubscriptionStatus } from '../../utils/enums';

import { AnalyticsAdminFinancialsKpi } from '../entities/analytics-admin-financials-kpi.entity';
import { AnalyticsAdminSecurityAudit } from '../entities/analytics-admin-security-audit.entity';
import { AnalyticsAdminMarketplaceHealth } from '../entities/analytics-admin-marketplace-health.entity';
import { AnalyticsAdminSubscriptionsKpi } from '../entities/analytics-admin-subscriptions-kpi.entity';
import { AnalyticsProfessionalFinancial } from '../entities/analytics-professional-financial.entity';
import { AnalyticsProfessionalConversion } from '../entities/analytics-professional-conversion.entity';
import { AnalyticsProfessionalReputation } from '../entities/analytics-professional-reputation.entity';
import { AnalyticsProfessionalMonthly } from '../entities/analytics-professional-monthly.entity';
import { User } from '../../users/entities/user.entity';
import { FetchAdminAnalyticsArgs } from '../dto/fetch-admin-analytics.args';
import { FetchProAnalyticsArgs } from '../dto/fetch-pro-analytics.args';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(AnalyticsAdminFinancialsKpi)
    private readonly adminFinancialsRepo: Repository<AnalyticsAdminFinancialsKpi>,
    @InjectRepository(AnalyticsAdminSecurityAudit)
    private readonly adminSecurityRepo: Repository<AnalyticsAdminSecurityAudit>,
    @InjectRepository(AnalyticsAdminMarketplaceHealth)
    private readonly adminHealthRepo: Repository<AnalyticsAdminMarketplaceHealth>,
    @InjectRepository(AnalyticsAdminSubscriptionsKpi)
    private readonly adminSubscriptionsRepo: Repository<AnalyticsAdminSubscriptionsKpi>,
    @InjectRepository(AnalyticsProfessionalFinancial)
    private readonly proFinancialsRepo: Repository<AnalyticsProfessionalFinancial>,
    @InjectRepository(AnalyticsProfessionalConversion)
    private readonly proConversionRepo: Repository<AnalyticsProfessionalConversion>,
    @InjectRepository(AnalyticsProfessionalReputation)
    private readonly proReputationRepo: Repository<AnalyticsProfessionalReputation>,
    @InjectRepository(AnalyticsProfessionalMonthly)
    private readonly proMonthlyRepo: Repository<AnalyticsProfessionalMonthly>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /** Lanza ForbiddenException si el profesional no tiene un plan Pro activo. */
  private async assertPro(professionalId: number): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId: professionalId },
    });
    const isPro =
      !!subscription &&
      [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING].includes(
        subscription.status,
      );
    if (!isPro) {
      throw new ForbiddenException(
        'La analítica avanzada es una función exclusiva del plan Pro.',
      );
    }
  }

  // --- Métricas Admin ---
  async getAdminFinancials(args: FetchAdminAnalyticsArgs): Promise<AnalyticsAdminFinancialsKpi[]> {
    return this.adminFinancialsRepo.find({ order: { updatedAt: 'DESC' } });
  }

  async getAdminSecurityAudits(args: FetchAdminAnalyticsArgs): Promise<AnalyticsAdminSecurityAudit[]> {
    return this.adminSecurityRepo.find({
      relations: { user: true },
      order: { updatedAt: 'DESC' },
    });
  }

  async getAdminMarketplaceHealth(args: FetchAdminAnalyticsArgs): Promise<AnalyticsAdminMarketplaceHealth[]> {
    return this.adminHealthRepo.find({ order: { updatedAt: 'DESC' } });
  }

  async getAdminSubscriptionsKpis(args: FetchAdminAnalyticsArgs): Promise<AnalyticsAdminSubscriptionsKpi[]> {
    return this.adminSubscriptionsRepo.find({ order: { updatedAt: 'DESC' } });
  }

  // --- Métricas Profesional ---
  async getProFinancials(args: FetchProAnalyticsArgs): Promise<AnalyticsProfessionalFinancial[]> {
    const user = await this.userRepo.findOne({ where: { uuid: args.professionalUuid } });
    if (!user) throw new NotFoundException(`Profesional ${args.professionalUuid} no encontrado`);

    return this.proFinancialsRepo.find({
      where: { professional: { id: user.id } },
      order: { updatedAt: 'DESC' },
    });
  }

  async getProConversion(args: FetchProAnalyticsArgs): Promise<AnalyticsProfessionalConversion[]> {
    const user = await this.userRepo.findOne({ where: { uuid: args.professionalUuid } });
    if (!user) throw new NotFoundException(`Profesional ${args.professionalUuid} no encontrado`);
    await this.assertPro(user.id);

    return this.proConversionRepo.find({
      where: { professional: { id: user.id } },
      order: { updatedAt: 'DESC' },
    });
  }

  async getProReputation(args: FetchProAnalyticsArgs): Promise<AnalyticsProfessionalReputation[]> {
    const user = await this.userRepo.findOne({ where: { uuid: args.professionalUuid } });
    if (!user) throw new NotFoundException(`Profesional ${args.professionalUuid} no encontrado`);

    return this.proReputationRepo.find({
      where: { professional: { id: user.id } },
      relations: { mostProfitableService: true },
      order: { updatedAt: 'DESC' },
    });
  }

  async getProMonthlyTrend(args: FetchProAnalyticsArgs): Promise<AnalyticsProfessionalMonthly[]> {
    const user = await this.userRepo.findOne({ where: { uuid: args.professionalUuid } });
    if (!user) throw new NotFoundException(`Profesional ${args.professionalUuid} no encontrado`);
    await this.assertPro(user.id);

    return this.proMonthlyRepo.find({
      where: { professional: { id: user.id } },
      order: { year: 'ASC', month: 'ASC' },
    });
  }
}
