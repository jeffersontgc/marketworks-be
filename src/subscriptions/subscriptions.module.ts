import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from './entities/subscription.entity';
import { SubscriptionInvoice } from './entities/subscription-invoice.entity';
import { SubscriptionsService } from './services/subscriptions.service';
import { SubscriptionsResolver } from './resolvers/subscriptions.resolver';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Subscription, SubscriptionInvoice]),
    UsersModule,
  ],
  providers: [SubscriptionsService, SubscriptionsResolver],
  exports: [TypeOrmModule, SubscriptionsService],
})
export class SubscriptionsModule {}
