import { Resolver, Query, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import {
  OwnUserArgs,
  OwnUserArgsGuard,
} from '../../auth/guards/own-user-args.guard';
import { AnalyticsService } from '../services/analytics.service';
import { AnalyticsAdminFinancialsKpi } from '../entities/analytics-admin-financials-kpi.entity';
import { AnalyticsAdminSecurityAudit } from '../entities/analytics-admin-security-audit.entity';
import { AnalyticsAdminMarketplaceHealth } from '../entities/analytics-admin-marketplace-health.entity';
import { AnalyticsAdminSubscriptionsKpi } from '../entities/analytics-admin-subscriptions-kpi.entity';
import { AnalyticsProfessionalFinancial } from '../entities/analytics-professional-financial.entity';
import { AnalyticsProfessionalConversion } from '../entities/analytics-professional-conversion.entity';
import { AnalyticsProfessionalReputation } from '../entities/analytics-professional-reputation.entity';
import { AnalyticsProfessionalMonthly } from '../entities/analytics-professional-monthly.entity';
import { FetchAdminAnalyticsArgs } from '../dto/fetch-admin-analytics.args';
import { FetchProAnalyticsArgs } from '../dto/fetch-pro-analytics.args';

@Resolver()
// Todo exige sesión; los KPIs de admin, además, rol ADMIN y los del profesional, ser el propio.
@UseGuards(GqlAuthGuard)
export class AnalyticsResolver {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Query(() => [AnalyticsAdminFinancialsKpi], { name: 'adminFinancialsKpis' })
  @UseGuards(AdminRoleGuard)
  getAdminFinancials(@Args() args: FetchAdminAnalyticsArgs) {
    return this.analyticsService.getAdminFinancials(args);
  }

  @Query(() => [AnalyticsAdminSecurityAudit], { name: 'adminSecurityAudits' })
  @UseGuards(AdminRoleGuard)
  getAdminSecurityAudits(@Args() args: FetchAdminAnalyticsArgs) {
    return this.analyticsService.getAdminSecurityAudits(args);
  }

  @Query(() => [AnalyticsAdminMarketplaceHealth], {
    name: 'adminMarketplaceHealth',
  })
  @UseGuards(AdminRoleGuard)
  getAdminMarketplaceHealth(@Args() args: FetchAdminAnalyticsArgs) {
    return this.analyticsService.getAdminMarketplaceHealth(args);
  }

  @Query(() => [AnalyticsAdminSubscriptionsKpi], {
    name: 'adminSubscriptionsKpis',
  })
  @UseGuards(AdminRoleGuard)
  getAdminSubscriptionsKpis(@Args() args: FetchAdminAnalyticsArgs) {
    return this.analyticsService.getAdminSubscriptionsKpis(args);
  }

  @Query(() => [AnalyticsProfessionalFinancial], {
    name: 'professionalFinancials',
  })
  @UseGuards(OwnUserArgsGuard)
  @OwnUserArgs('professionalUuid')
  getProFinancials(@Args() args: FetchProAnalyticsArgs) {
    return this.analyticsService.getProFinancials(args);
  }

  @Query(() => [AnalyticsProfessionalConversion], {
    name: 'professionalConversions',
  })
  @UseGuards(ProSubscriptionGuard)
  getProConversion(@Args() args: FetchProAnalyticsArgs) {
    return this.analyticsService.getProConversion(args);
  }

  @Query(() => [AnalyticsProfessionalReputation], {
    name: 'professionalReputation',
  })
  @UseGuards(OwnUserArgsGuard)
  @OwnUserArgs('professionalUuid')
  getProReputation(@Args() args: FetchProAnalyticsArgs) {
    return this.analyticsService.getProReputation(args);
  }

  @Query(() => [AnalyticsProfessionalMonthly], {
    name: 'professionalMonthlyTrend',
  })
  @UseGuards(ProSubscriptionGuard)
  getProMonthlyTrend(@Args() args: FetchProAnalyticsArgs) {
    return this.analyticsService.getProMonthlyTrend(args);
  }
}
