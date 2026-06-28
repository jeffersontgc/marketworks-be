import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsAdminFinancialsKpi } from './entities/analytics-admin-financials-kpi.entity';
import { AnalyticsAdminSecurityAudit } from './entities/analytics-admin-security-audit.entity';
import { AnalyticsAdminMarketplaceHealth } from './entities/analytics-admin-marketplace-health.entity';
import { AnalyticsAdminSubscriptionsKpi } from './entities/analytics-admin-subscriptions-kpi.entity';
import { AnalyticsProfessionalFinancial } from './entities/analytics-professional-financial.entity';
import { AnalyticsProfessionalConversion } from './entities/analytics-professional-conversion.entity';
import { AnalyticsProfessionalReputation } from './entities/analytics-professional-reputation.entity';
import { AnalyticsProfessionalMonthly } from './entities/analytics-professional-monthly.entity';
import { AnalyticsService } from './services/analytics.service';
import { AnalyticsResolver } from './resolvers/analytics.resolver';
import { UsersModule } from '../users/users.module';
import { MarketplaceHealthListener } from './listeners/marketplace-health.listener';
import { AdminFinancialsKpiListener } from './listeners/admin-financials-kpi.listener';
import { AdminSecurityAuditListener } from './listeners/admin-security-audit.listener';
import { AdminSubscriptionsKpiListener } from './listeners/admin-subscriptions-kpi.listener';
import { ProfessionalFinancialsListener } from './listeners/professional-financials.listener';
import { ProfessionalConversionListener } from './listeners/professional-conversion.listener';
import { ProfessionalReputationListener } from './listeners/professional-reputation.listener';
import { Service } from '../services/entities/service.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { Work } from '../works/entities/work.entity';
import { UserReport } from '../bookings/entities/user-report.entity';
import { Review } from '../bookings/entities/review.entity';
import { Subscription } from '../subscriptions/entities/subscription.entity';
import { SubscriptionInvoice } from '../subscriptions/entities/subscription-invoice.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AnalyticsAdminFinancialsKpi,
      AnalyticsAdminSecurityAudit,
      AnalyticsAdminMarketplaceHealth,
      AnalyticsAdminSubscriptionsKpi,
      AnalyticsProfessionalFinancial,
      AnalyticsProfessionalConversion,
      AnalyticsProfessionalReputation,
      AnalyticsProfessionalMonthly,
      Service,
      Conversation,
      Booking,
      Work,
      UserReport,
      Review,
      Subscription,
      SubscriptionInvoice,
    ]),
    UsersModule,
  ],
  providers: [
    AnalyticsService,
    AnalyticsResolver,
    MarketplaceHealthListener,
    AdminFinancialsKpiListener,
    AdminSecurityAuditListener,
    AdminSubscriptionsKpiListener,
    ProfessionalFinancialsListener,
    ProfessionalConversionListener,
    ProfessionalReputationListener,
  ],
  exports: [TypeOrmModule, AnalyticsService],
})
export class AnalyticsModule {}
