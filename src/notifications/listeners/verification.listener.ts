import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { NotificationsService } from '../services/notifications.service';
import { NotificationType } from '../../utils/enums';

interface VerificationResolvedPayload {
  userId: number;
  approved: boolean;
}

/** Notifica al profesional el resultado de su verificación de documentos. */
@Injectable()
export class VerificationListener {
  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent('user.verification.resolved')
  async handleResolved(payload: VerificationResolvedPayload): Promise<void> {
    if (!payload?.userId) return;

    if (payload.approved) {
      await this.notificationsService.notifyUser({
        userId: Number(payload.userId),
        type: NotificationType.SYSTEM,
        title: '¡Su cuenta fue verificada! ✅',
        description:
          'Ya tiene la insignia de verificado: genera más confianza y lo eligen más clientes.',
      });
      return;
    }

    await this.notificationsService.notifyUser({
      userId: Number(payload.userId),
      type: NotificationType.SYSTEM,
      title: 'Su verificación fue rechazada',
      description:
        'Revise que sus documentos sean legibles y estén vigentes, y vuelva a enviarlos desde Perfil → Verificación.',
    });
  }
}
