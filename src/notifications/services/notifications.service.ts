import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { CreateNotificationInput } from '../dto/create-notification.input';
import { FetchNotificationsArgs } from '../dto/fetch-notifications.args';
import { SuccessResponse } from '../../utils/models/success';
import { PushService } from '../push/push.service';
import { NotificationType, UserRole } from '../../utils/enums';

/** Parámetros del canal unificado de notificación (in-app + push). */
export interface NotifyUserParams {
  userId: number;
  type: NotificationType;
  title: string;
  description: string;
  redirectUuid?: string | null;
  /** Columna de preferencia a respetar (si el usuario la apagó, no se envía). */
  pref?: 'allow_messages' | 'allow_reviews';
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly pushService: PushService,
  ) {}

  /**
   * Canal unificado: guarda la notificación in-app Y envía push al dispositivo
   * del usuario, respetando su preferencia (si se indica). Los errores de push
   * no interrumpen el flujo que la disparó.
   */
  async notifyUser(params: NotifyUserParams): Promise<void> {
    const { userId, type, title, description, redirectUuid, pref } = params;

    // Token push y preferencia en una sola consulta: esto corre en cada mensaje
    // del chat. Sin fila de preferencias = todo permitido (default true).
    const recipients: { pushToken: string | null; allow: boolean | null }[] =
      await this.userRepo.query(
        `SELECT u.expo_push_token AS "pushToken", ${pref ? `s.${pref}` : 'NULL'} AS allow
           FROM users u
           LEFT JOIN user_notification_settings s ON s.user_id = u.id
          WHERE u.id = $1`,
        [userId],
      );
    const recipient = recipients[0];
    if (!recipient || recipient.allow === false) return;

    // `insert` y no `save`: un solo INSERT, sin transacción ni recarga.
    await this.notificationRepo.insert(
      this.notificationRepo.create({
        uuid: uuidv4(),
        userId,
        type,
        title,
        description,
        redirectUuid: redirectUuid ?? undefined,
      }),
    );

    if (recipient.pushToken) {
      await this.pushService.sendToTokens(
        [recipient.pushToken],
        title,
        description,
        { type, redirectUuid: redirectUuid ?? null },
      );
    }
  }

  /**
   * Push REAL de prueba al dispositivo del usuario (vía Expo Push API), con
   * imagen — idéntica a la de una promo. Requiere token push registrado.
   */
  async sendTestPush(userUuid: string): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);
    if (!user.expoPushToken) {
      return {
        status: 'no_token',
        message:
          'No hay token push registrado. Instale el build nuevo y vuelva a iniciar sesión.',
      };
    }
    await this.pushService.sendToTokens(
      [user.expoPushToken],
      'Juan Pérez lanzó una promoción 🔥',
      'Instalación de aire acondicionado · de C$1,000 a C$700 (−30%) · válida hasta el 30 de julio',
      { type: 'PROMO' },
    );
    return { status: 'ok' };
  }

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

  /** Marca como leída una notificación del propio usuario (las ajenas: "no existe"). */
  async markAsRead(
    uuid: string,
    viewer: { uuid: string; role: UserRole | null },
  ): Promise<SuccessResponse> {
    const notification = await this.notificationRepo.findOne({
      where: { uuid },
      relations: { user: true },
    });
    const isOwner =
      viewer.role === UserRole.ADMIN ||
      notification?.user?.uuid === viewer.uuid;
    if (!notification || !isOwner)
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
