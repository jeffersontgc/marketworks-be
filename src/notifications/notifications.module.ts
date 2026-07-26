import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { Notification } from './entities/notification.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { User } from '../users/entities/user.entity';
import { Service } from '../services/entities/service.entity';
import { NotificationsService } from './services/notifications.service';
import { NotificationsResolver } from './resolvers/notifications.resolver';
import { BookingStatusListener } from './listeners/booking-status.listener';
import { SubscriptionListener } from './listeners/subscription.listener';
import { PushService } from './push/push.service';
import { FollowersFanoutProcessor } from './processors/followers-fanout.processor';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, Booking, User, Service]),
    // Cola de fan-out de notificaciones (BullMQ sobre Redis).
    BullModule.registerQueue({
      name: 'notifications',
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: 100,
      },
    }),
    UsersModule,
  ],
  providers: [
    NotificationsService,
    NotificationsResolver,
    BookingStatusListener,
    SubscriptionListener,
    PushService,
    FollowersFanoutProcessor,
  ],
  exports: [TypeOrmModule, NotificationsService, PushService, BullModule],
})
export class NotificationsModule {}
