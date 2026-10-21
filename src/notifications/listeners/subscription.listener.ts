import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { NotificationsService } from '../services/notifications.service';
import { NotificationType } from '../../utils/enums';

interface SubscriptionEventPayload {
  uuid: string;
  userId?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Notifica al profesional los eventos críticos de su suscripción Pro. */
@Injectable()
export class SubscriptionListener {
  constructor(
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue,
  ) {}

  /** Falló el cobro (past_due): pedirle que actualice el método de pago. */
  @OnEvent('subscription.payment.failed')
  async handlePaymentFailed(payload: SubscriptionEventPayload): Promise<void> {
    if (!payload?.userId) return;
    await this.notificationsService.notifyUser({
      userId: Number(payload.userId),
      type: NotificationType.SYSTEM,
      title: 'No pudimos cobrar su plan Pro ⚠️',
      description:
        'Actualice su método de pago para no perder sus beneficios: aparecer primero, estadísticas y quién lo visita.',
    });
  }

  /** La suscripción venció / fue cancelada definitivamente. */
  @OnEvent('subscription.canceled')
  async handleCanceled(payload: SubscriptionEventPayload): Promise<void> {
    if (!payload?.userId) return;
    await this.notificationsService.notifyUser({
      userId: Number(payload.userId),
      type: NotificationType.SYSTEM,
      title: 'Su plan Pro venció',
      description:
        'Renueve su suscripción para volver a aparecer primero en las búsquedas y recuperar sus estadísticas.',
    });
  }

  /**
   * Al activarse o renovarse la suscripción se agenda el recordatorio de
   * renovación: 3 días antes del fin del período (o 1 día antes si falta
   * menos). El jobId incluye el fin del período → un solo recordatorio por
   * ciclo, y el job re-verifica vigencia al ejecutarse.
   */
  @OnEvent('subscription.activated')
  @OnEvent('subscription.updated')
  async scheduleRenewalReminder(payload: { uuid: string }): Promise<void> {
    if (!payload?.uuid) return;
    const subscription = await this.subRepo.findOne({
      where: { uuid: payload.uuid },
    });
    if (!subscription?.currentPeriodEnd) return;

    const endMs = new Date(subscription.currentPeriodEnd).getTime();
    let remindAt = endMs - 3 * DAY_MS;
    if (remindAt <= Date.now()) remindAt = endMs - 1 * DAY_MS;
    if (remindAt <= Date.now()) return; // período demasiado próximo/pasado

    await this.notificationsQueue.add(
      'subscription-renewal-reminder',
      { subscriptionUuid: subscription.uuid, expectedEndMs: endMs },
      {
        delay: remindAt - Date.now(),
        jobId: `sub-renew-${subscription.uuid}-${endMs}`,
      },
    );
  }
}
