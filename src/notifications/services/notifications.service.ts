import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { CreateNotificationInput } from '../dto/create-notification.input';
import { FetchNotificationsArgs } from '../dto/fetch-notifications.args';
import { SuccessResponse } from '../../../utils/models/success';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async findAll(args: FetchNotificationsArgs) {
    const { page, take, userUuid, isRead } = args;
    const skip = (page - 1) * take;

    const where: any = { user: { uuid: userUuid } };
    if (isRead !== undefined) {
      where.isRead = isRead;
    }

    const [data, total] = await this.notificationRepo.findAndCount({
      where,
      relations: { user: true },
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  async create(args: CreateNotificationInput): Promise<SuccessResponse> {
    const { userUuid, ...rest } = args;

    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    const notification = this.notificationRepo.create({
      ...rest,
      uuid: uuidv4(),
      user,
    });

    const saved = await this.notificationRepo.save(notification);
    return { status: 'ok', uuid: saved.uuid };
  }

  async markAsRead(uuid: string): Promise<SuccessResponse> {
    const notification = await this.notificationRepo.findOne({
      where: { uuid },
    });
    if (!notification)
      throw new NotFoundException(`Notificación ${uuid} no existe`);

    await this.notificationRepo.update(
      { id: notification.id },
      { isRead: true },
    );
    return { status: 'ok', uuid };
  }

  async markAllAsRead(userUuid: string): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    await this.notificationRepo.update(
      { user: { id: user.id } },
      { isRead: true },
    );
    return { status: 'ok', uuid: userUuid };
  }
}
