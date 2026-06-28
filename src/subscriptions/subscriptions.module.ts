import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from './entities/subscription.entity';
import { SubscriptionInvoice } from './entities/subscription-invoice.entity';
import { SubscriptionsService } from './services/subscriptions.service';
import { StripeService } from './services/stripe.service';
import { SubscriptionsResolver } from './resolvers/subscriptions.resolver';
import { StripeWebhookController } from './controllers/stripe-webhook.controller';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Subscription, SubscriptionInvoice]),
    UsersModule,
  ],
  controllers: [StripeWebhookController],
  providers: [SubscriptionsService, StripeService, SubscriptionsResolver],
  exports: [TypeOrmModule, SubscriptionsService, StripeService],
})
export class SubscriptionsModule {}
