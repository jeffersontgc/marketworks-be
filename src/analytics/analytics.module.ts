import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsAdminFinancialsKpi } from './entities/analytics-admin-financials-kpi.entity';
import { AnalyticsAdminSecurityAudit } from './entities/analytics-admin-security-audit.entity';
import { AnalyticsAdminMarketplaceHealth } from './entities/analytics-admin-marketplace-health.entity';
import { AnalyticsAdminSubscriptionsKpi } from './entities/analytics-admin-subscriptions-kpi.entity';
import { AnalyticsProfessionalFinancial } from './entities/analytics-professional-financial.entity';
import { AnalyticsProfessionalConversion } from './entities/analytics-professional-conversion.entity';
import { AnalyticsProfessionalReputation } from './entities/analytics-professional-reputation.entity';
import { AnalyticsService } from './services/analytics.service';
import { AnalyticsResolver } from './resolvers/analytics.resolver';
import { UsersModule } from '../users/users.module';
import { MarketplaceHealthListener } from './listeners/marketplace-health.listener';
import { AdminFinancialsKpiListener } from './listeners/admin-financials-kpi.listener';
import { AdminSecurityAuditListener } from './listeners/admin-security-audit.listener';
import { Service } from '../services/entities/service.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { Work } from '../works/entities/work.entity';
import { UserReport } from '../bookings/entities/user-report.entity';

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
      Service,
      Conversation,
      Booking,
      Work,
      UserReport,
    ]),
    UsersModule,
  ],
  providers: [AnalyticsService, AnalyticsResolver, MarketplaceHealthListener, AdminFinancialsKpiListener, AdminSecurityAuditListener],
  exports: [TypeOrmModule, AnalyticsService],
})
export class AnalyticsModule {}
