import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './entities/notification.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { NotificationsService } from './services/notifications.service';
import { NotificationsResolver } from './resolvers/notifications.resolver';
import { BookingStatusListener } from './listeners/booking-status.listener';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, Booking]), UsersModule],
  providers: [NotificationsService, NotificationsResolver, BookingStatusListener],
  exports: [TypeOrmModule, NotificationsService],
})
export class NotificationsModule {}
