import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import {
  OwnUserArgs,
  OwnUserArgsGuard,
} from '../../auth/guards/own-user-args.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { Notification } from '../entities/notification.entity';
import { NotificationsService } from '../services/notifications.service';
import { NotificationsPaginated } from '../models/notifications';
import { CreateNotificationInput } from '../dto/create-notification.input';
import { FetchNotificationsArgs } from '../dto/fetch-notifications.args';
import { SuccessResponse } from '../../utils/models/success';

/** Bandeja de notificaciones: cada usuario solo ve y marca las suyas. */
@Resolver(() => Notification)
@UseGuards(GqlAuthGuard, OwnUserArgsGuard)
export class NotificationsResolver {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * Envía una push REAL de prueba al dispositivo del propio usuario (mismo
   * pipeline que las promos, incluida la imagen). Para QA visual del push.
   */
  @Mutation(() => SuccessResponse)
  @OwnUserArgs('userUuid')
  sendTestPush(@Args('userUuid', { type: () => String }) userUuid: string) {
    return this.notificationsService.sendTestPush(userUuid);
  }

  @Query(() => NotificationsPaginated, { name: 'notifications' })
  @OwnUserArgs('userUuid')
  findAll(@Args() args: FetchNotificationsArgs) {
    return this.notificationsService.findAll(args);
  }

  /** Crear notificaciones a mano es de administración (el sistema usa `notifyUser`). */
  @Mutation(() => SuccessResponse)
  @UseGuards(AdminRoleGuard)
  createNotification(@Args('input') input: CreateNotificationInput) {
    return this.notificationsService.create(input);
  }

  @Mutation(() => SuccessResponse)
  markNotificationAsRead(
    @Args('uuid', { type: () => String }) uuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    return this.notificationsService.markAsRead(uuid, user);
  }

  @Mutation(() => SuccessResponse)
  @OwnUserArgs('userUuid')
  markAllNotificationsAsRead(
    @Args('userUuid', { type: () => String }) userUuid: string,
  ) {
    return this.notificationsService.markAllAsRead(userUuid);
  }
}
