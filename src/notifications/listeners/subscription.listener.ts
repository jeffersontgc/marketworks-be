import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { NotificationsService } from '../services/notifications.service';
import { NotificationType } from '../../utils/enums';

interface SubscriptionEventPayload {
  uuid: string;
  userId?: number;
}

/** Notifica al profesional los eventos críticos de su suscripción Pro. */
@Injectable()
export class SubscriptionListener {
  constructor(private readonly notificationsService: NotificationsService) {}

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
}
