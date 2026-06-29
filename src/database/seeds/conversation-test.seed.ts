import source from '../../../ormconfig';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../../users/entities/user.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Message } from '../../conversations/entities/message.entity';
import { MessageFile } from '../../conversations/entities/message-file.entity';
import { MessageType, OfferStatus, BookingStatus } from '../../utils/enums';

/**
 * Seed de PRUEBA para el chat (estilo WhatsApp Web) del profesional.
 * Crea una conversación ligada a una reserva existente entre el profesional y
 * el cliente de prueba, con mensajes de texto y una oferta PENDIENTE del cliente
 * (para probar aceptar/rechazar). Requiere correr antes `yarn db:seed:bookings`.
 *
 *   PRO_EMAIL=otro@correo.com yarn ts-node src/database/seeds/conversation-test.seed.ts
 */
const PRO_EMAIL = process.env.PRO_EMAIL || 'jeffersonirigoyen@gmail.com';
const CLIENT_EMAIL = 'cliente.prueba@marketworks.test';

async function run() {
  await source.initialize();
  try {
    const userRepo = source.getRepository(User);
    const bookingRepo = source.getRepository(Booking);
    const convRepo = source.getRepository(Conversation);
    const msgRepo = source.getRepository(Message);
    const fileRepo = source.getRepository(MessageFile);

    const pro = await userRepo.findOne({ where: { email: PRO_EMAIL } });
    if (!pro) throw new Error(`No existe profesional ${PRO_EMAIL}.`);
    const client = await userRepo.findOne({ where: { email: CLIENT_EMAIL } });
    if (!client)
      throw new Error(
        `No existe el cliente de prueba. Corre primero: yarn db:seed:bookings`,
      );

    // Se ata a una reserva ACTIVA (no terminal) para que el chat quede abierto.
    const booking = await bookingRepo.findOne({
      where: {
        professionalId: pro.id,
        clientId: client.id,
        status: In([
          BookingStatus.PENDING,
          BookingStatus.ACCEPTED,
          BookingStatus.ON_THE_WAY,
          BookingStatus.IN_PROGRESS,
        ]),
      },
      order: { scheduledAt: 'ASC' },
    });
    if (!booking)
      throw new Error(
        `No hay reservas entre ${PRO_EMAIL} y el cliente. Corre: yarn db:seed:bookings`,
      );

    let conversation = await convRepo.findOne({
      where: { bookingId: booking.id },
    });
    if (conversation) {
      const prev = await msgRepo.find({
        where: { conversationId: conversation.id },
      });
      if (prev.length > 0) {
        await fileRepo.delete({ messageId: In(prev.map((m) => m.id)) });
        await msgRepo.delete({ conversationId: conversation.id });
      }
    } else {
      conversation = await convRepo.save(
        convRepo.create({
          uuid: uuidv4(),
          client,
          professional: pro,
          booking,
        }),
      );
    }

    const samples: {
      sender: User;
      type: MessageType;
      text?: string;
      offerAmount?: number;
      offerStatus?: OfferStatus;
      isRead: boolean;
      files?: { url: string; type: string }[];
    }[] = [
      {
        sender: client,
        type: MessageType.TEXT,
        text: 'Hola, buenas. ¿Podríamos coordinar la visita para el trabajo?',
        isRead: true,
      },
      {
        sender: pro,
        type: MessageType.TEXT,
        text: '¡Hola! Claro que sí, con gusto. ¿Qué día le queda mejor?',
        isRead: true,
      },
      {
        sender: client,
        type: MessageType.TEXT,
        text: 'Le comparto una foto de cómo quedó la fuga.',
        isRead: true,
        files: [
          {
            url: 'https://picsum.photos/seed/marketworks1/600/400',
            type: 'image/jpeg',
          },
        ],
      },
      {
        sender: pro,
        type: MessageType.TEXT,
        text: 'Gracias. Le envío la cotización en PDF.',
        isRead: true,
        files: [
          {
            url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            type: 'application/pdf',
          },
        ],
      },
      {
        sender: client,
        type: MessageType.TEXT,
        text: 'Perfecto. ¿El precio incluye los materiales?',
        isRead: false,
      },
      {
        sender: client,
        type: MessageType.OFFER,
        offerAmount: 1200,
        offerStatus: OfferStatus.PENDING,
        isRead: false,
      },
    ];

    for (const s of samples) {
      const saved = await msgRepo.save(
        msgRepo.create({
          uuid: uuidv4(),
          conversation,
          sender: s.sender,
          type: s.type,
          messageText: s.text ?? null,
          offerAmount: s.offerAmount ?? null,
          offerCurrency: s.type === MessageType.OFFER ? 'NIO' : null,
          offerStatus: s.offerStatus ?? null,
          isRead: s.isRead,
        }),
      );
      if (s.files && s.files.length > 0) {
        await fileRepo.save(
          s.files.map((f) =>
            fileRepo.create({
              uuid: uuidv4(),
              fileUrl: f.url,
              fileType: f.type,
              message: saved,
            }),
          ),
        );
      }
    }

    const unread = samples.filter((s) => !s.isRead).length;
    console.log(
      `✅ Conversación de prueba lista para ${PRO_EMAIL} (${samples.length} mensajes, ${unread} sin leer).`,
    );
  } catch (error: any) {
    console.error('Error en seed de conversación:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
