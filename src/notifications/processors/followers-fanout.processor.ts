import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';

import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { PushService } from '../push/push.service';
import { NotificationType } from '../../utils/enums';

interface FanoutJob {
  professionalId: number | string;
  serviceId: number | string;
}

const DB_BATCH = 500;

/**
 * Procesa el fan-out de notificaciones a los seguidores de un profesional POR
 * LOTES: pagina seguidores (keyset por id), inserta las notificaciones in-app en
 * bloque y envía los push del lote. Corre en background (BullMQ), con reintentos.
 */
@Processor('notifications')
export class FollowersFanoutProcessor extends WorkerHost {
  private readonly logger = new Logger(FollowersFanoutProcessor.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly pushService: PushService,
  ) {
    super();
  }

  async process(job: Job<FanoutJob>): Promise<void> {
    switch (job.name) {
      case 'promo-followers':
        return this.fanout(job.data, {
          type: NotificationType.PROMO,
          prefColumn: 'allow_promos',
          copy: (proName, svc) => ({
            title: `${proName} lanzó una promoción 🔥`,
            body: this.promoBody(svc),
          }),
        });
      case 'new-service-followers':
        return this.fanout(job.data, {
          type: NotificationType.SERVICE_NEW,
          prefColumn: 'allow_services',
          copy: (proName, svc) => ({
            title: `${proName} publicó un servicio nuevo`,
            body: this.newServiceBody(svc),
          }),
        });
      default:
        this.logger.warn(`Job desconocido: ${job.name}`);
    }
  }

  private cordoba(n: number): string {
    return `C$${Math.round(Number(n)).toLocaleString('es-NI')}`;
  }

  /** Cuerpo de la notificación de promo: servicio, precios, % y vigencia. */
  private promoBody(svc: Service): string {
    const parts: string[] = [svc.title];
    if (svc.basePrice != null && svc.promoPrice != null) {
      const off = Math.round(
        (1 - Number(svc.promoPrice) / Number(svc.basePrice)) * 100,
      );
      parts.push(
        `de ${this.cordoba(svc.basePrice)} a ${this.cordoba(svc.promoPrice)} (−${off}%)`,
      );
    }
    if (svc.promoEndAt) {
      const until = new Date(svc.promoEndAt).toLocaleDateString('es-NI', {
        day: 'numeric',
        month: 'long',
      });
      parts.push(`válida hasta el ${until}`);
    }
    return parts.join(' · ');
  }

  /** Cuerpo de la notificación de servicio nuevo: título y precio de partida. */
  private newServiceBody(svc: Service): string {
    if (svc.basePrice != null) {
      return `${svc.title} · desde ${this.cordoba(svc.basePrice)}`;
    }
    return `${svc.title} · precio a convenir`;
  }

  private async fanout(
    data: FanoutJob,
    opts: {
      type: NotificationType;
      prefColumn: 'allow_promos' | 'allow_services';
      copy: (proName: string, svc: Service) => { title: string; body: string };
    },
  ): Promise<void> {
    const pro = await this.userRepo.findOne({
      where: { id: Number(data.professionalId) },
    });
    const svc = await this.serviceRepo.findOne({
      where: { id: Number(data.serviceId) },
    });
    if (!pro || !svc) return;

    const proName = `${pro.firstname} ${pro.lastname}`.trim();
    const { title, body: description } = opts.copy(proName, svc);

    let lastId = 0;
    let total = 0;
    // Pagina seguidores por keyset (uf.id) respetando la preferencia del
    // seguidor; `prefColumn` es un valor interno controlado (no input).
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const rows: { uf_id: string; follower_id: string; token: string | null }[] =
        await this.notifRepo.query(
          `SELECT uf.id AS uf_id, uf.follower_id AS follower_id, u.expo_push_token AS token
             FROM user_follows uf
             JOIN users u ON u.id = uf.follower_id
             LEFT JOIN user_notification_settings s ON s.user_id = uf.follower_id
            WHERE uf.professional_id = $1
              AND uf.id > $2
              AND COALESCE(s.${opts.prefColumn}, true) = true
            ORDER BY uf.id ASC
            LIMIT $3`,
          [Number(data.professionalId), lastId, DB_BATCH],
        );
      if (rows.length === 0) break;

      const notifications = rows.map((r) =>
        this.notifRepo.create({
          userId: Number(r.follower_id),
          type: opts.type,
          title,
          description,
          redirectUuid: svc.uuid,
          isRead: false,
        }),
      );
      await this.notifRepo.insert(notifications);

      await this.pushService.sendToTokens(
        rows.map((r) => r.token),
        title,
        description,
        { type: opts.type, serviceUuid: svc.uuid },
      );

      total += rows.length;
      lastId = Number(rows[rows.length - 1].uf_id);
      if (rows.length < DB_BATCH) break;
    }

    this.logger.log(
      `Fan-out ${opts.type} servicio=${svc.uuid} → ${total} seguidores notificados`,
    );
  }
}
