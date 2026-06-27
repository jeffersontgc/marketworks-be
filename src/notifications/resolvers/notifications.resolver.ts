import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { Notification } from '../entities/notification.entity';
import { NotificationsService } from '../services/notifications.service';
import { NotificationsPaginated } from '../models/notifications';
import { CreateNotificationInput } from '../dto/create-notification.input';
import { FetchNotificationsArgs } from '../dto/fetch-notifications.args';
import { SuccessResponse } from '../../../utils/models/success';

@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Query(() => NotificationsPaginated, { name: 'notifications' })
  findAll(@Args() args: FetchNotificationsArgs) {
    return this.notificationsService.findAll(args);
  }

  @Mutation(() => SuccessResponse)
  createNotification(@Args('input') input: CreateNotificationInput) {
    return this.notificationsService.create(input);
  }

  @Mutation(() => SuccessResponse)
  markNotificationAsRead(@Args('uuid', { type: () => String }) uuid: string) {
    return this.notificationsService.markAsRead(uuid);
  }

  @Mutation(() => SuccessResponse)
  markAllNotificationsAsRead(
    @Args('userUuid', { type: () => String }) userUuid: string,
  ) {
    return this.notificationsService.markAllAsRead(userUuid);
  }
}
