import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserFollow } from './entities/user-follow.entity';
import { User } from '../users/entities/user.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { FollowsService } from './services/follows.service';
import { FollowsResolver } from './resolvers/follows.resolver';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserFollow, User, Notification]),
    NotificationsModule, // provee PushService
  ],
  providers: [FollowsService, FollowsResolver],
  exports: [TypeOrmModule, FollowsService],
})
export class FollowsModule {}
