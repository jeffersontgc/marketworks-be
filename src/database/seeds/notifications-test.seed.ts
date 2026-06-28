import source from '../../../ormconfig';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../../users/entities/user.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { NotificationType } from '../../utils/enums';

/**
 * Seed de PRUEBA para la vista de Notificaciones.
 * Genera notificaciones (variadas, repartidas en varios días, algunas sin leer)
 * para el profesional indicado. Idempotente: limpia las previas del usuario.
 *
 *   PRO_EMAIL=otro@correo.com yarn ts-node src/database/seeds/notifications-test.seed.ts
 */
const PRO_EMAIL = process.env.PRO_EMAIL || 'jeffersonirigoyen@gmail.com';
const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await source.initialize();
  try {
    const userRepo = source.getRepository(User);
    const notifRepo = source.getRepository(Notification);

    const user = await userRepo.findOne({ where: { email: PRO_EMAIL } });
    if (!user) throw new Error(`No existe usuario con email ${PRO_EMAIL}.`);

    // Limpia notificaciones previas (idempotente)
    await notifRepo.delete({ userId: user.id });

    const samples: {
      type: NotificationType;
      title: string;
      description: string;
      isRead: boolean;
      daysAgo: number;
    }[] = [
      {
        type: NotificationType.MESSAGE,
        title: 'Nuevo mensaje',
        description: 'María González te escribió sobre tu servicio de plomería.',
        isRead: false,
        daysAgo: 0,
      },
      {
        type: NotificationType.REVIEW,
        title: 'Nueva reseña',
        description: 'Recibiste una reseña de 5★ en "Cambio de grifería".',
        isRead: false,
        daysAgo: 0,
      },
      {
        type: NotificationType.SERVICE_NEW,
        title: 'Tu servicio fue publicado',
        description: '"Instalación eléctrica" ya aparece en las búsquedas.',
        isRead: false,
        daysAgo: 1,
      },
      {
        type: NotificationType.MESSAGE,
        title: 'Nuevo mensaje',
        description: 'Carlos Pérez quiere negociar el precio de una reserva.',
        isRead: true,
        daysAgo: 1,
      },
      {
        type: NotificationType.REVIEW,
        title: 'Nueva reseña',
        description: 'Recibiste una reseña de 4★.',
        isRead: true,
        daysAgo: 3,
      },
      {
        type: NotificationType.SERVICE_NEW,
        title: 'Novedad',
        description: 'Activa el plan Pro para destacar tus servicios.',
        isRead: true,
        daysAgo: 6,
      },
    ];

    const now = Date.now();
    for (const s of samples) {
      const saved = await notifRepo.save(
        notifRepo.create({
          uuid: uuidv4(),
          userId: user.id,
          type: s.type,
          title: s.title,
          description: s.description,
          isRead: s.isRead,
        }),
      );
      // Ajusta createdAt al día deseado (CreateDateColumn pone "ahora" al insertar).
      const when = new Date(now - s.daysAgo * DAY - 3 * 60 * 60 * 1000);
      await notifRepo.query(
        'UPDATE notifications SET "createdAt" = $1 WHERE id = $2',
        [when, saved.id],
      );
    }

    const unread = samples.filter((s) => !s.isRead).length;
    console.log(
      `✅ Creadas ${samples.length} notificaciones (${unread} sin leer) para ${PRO_EMAIL}`,
    );
  } catch (error: any) {
    console.error('Error en seed de notificaciones:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
