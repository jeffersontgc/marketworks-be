import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './entities/notification.entity';
import { NotificationsService } from './services/notifications.service';
import { NotificationsResolver } from './resolvers/notifications.resolver';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification]),
    UsersModule,
  ],
  providers: [NotificationsService, NotificationsResolver],
  exports: [TypeOrmModule, NotificationsService],
})
export class NotificationsModule {}
