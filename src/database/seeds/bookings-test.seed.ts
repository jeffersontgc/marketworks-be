import source from '../../../ormconfig';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../../users/entities/user.entity';
import { Role } from '../../roles/entities/role.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Review } from '../../bookings/entities/review.entity';
import { Service } from '../../services/entities/service.entity';
import { BookingStatus, UserRole } from '../../utils/enums';

/**
 * Seed de PRUEBA para la vista de Reservas del profesional.
 * Crea (si no existe) un cliente de prueba y le genera reservas en todos los
 * estados para el profesional indicado. Idempotente: limpia las previas.
 *
 *   PRO_EMAIL=otro@correo.com yarn ts-node src/database/seeds/bookings-test.seed.ts
 */
const PRO_EMAIL = process.env.PRO_EMAIL || 'jeffersonirigoyen@gmail.com';
const CLIENT_EMAIL = 'cliente.prueba@marketworks.test';
const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await source.initialize();
  try {
    const userRepo = source.getRepository(User);
    const roleRepo = source.getRepository(Role);
    const bookingRepo = source.getRepository(Booking);
    const reviewRepo = source.getRepository(Review);
    const serviceRepo = source.getRepository(Service);

    const pro = await userRepo.findOne({ where: { email: PRO_EMAIL } });
    if (!pro) {
      throw new Error(
        `No existe un profesional con email ${PRO_EMAIL}. Regístralo o pasa PRO_EMAIL=...`,
      );
    }

    // Cliente de prueba
    let client = await userRepo.findOne({ where: { email: CLIENT_EMAIL } });
    if (!client) {
      const clientRole = await roleRepo.findOne({
        where: { value: UserRole.CLIENT },
      });
      if (!clientRole) throw new Error('Falta el rol CLIENT (corre yarn db:seed).');
      client = await userRepo.save(
        userRepo.create({
          firstname: 'Cliente',
          lastname: 'Prueba',
          email: CLIENT_EMAIL,
          phone: '88887777',
          password: await bcrypt.hash('password123', 12),
          authProvider: 'local',
          role: clientRole,
        }),
      );
      console.log(`Cliente de prueba creado: ${CLIENT_EMAIL}`);
    }

    // Asegura datos de contacto para la vista de detalle (cliente ya existente).
    if (!client.phone) {
      client.phone = '88887777';
      await userRepo.save(client);
    }

    // Servicio del profesional (opcional, para asociar)
    const service = await serviceRepo.findOne({
      where: { professional: { id: pro.id } },
    });

    // Limpia reservas/reseñas de prueba previas (idempotente)
    const previous = await bookingRepo.find({
      where: { clientId: client.id, professionalId: pro.id },
    });
    if (previous.length) {
      await reviewRepo.delete({ professionalId: pro.id, clientId: client.id });
      await bookingRepo.remove(previous);
      console.log(`Eliminadas ${previous.length} reservas de prueba previas`);
    }

    const now = Date.now();
    const samples: {
      title: string;
      status: BookingStatus;
      when: number;
      price: number;
      address: string;
      latitude: number;
      longitude: number;
      review?: { rating: number; comment: string };
    }[] = [
      {
        title: 'Reparación de tubería',
        status: BookingStatus.PENDING,
        when: now + 2 * DAY,
        price: 800,
        address: 'Granada, Barrio Xalteva',
        latitude: 11.9344,
        longitude: -85.956,
      },
      {
        title: 'Instalación eléctrica',
        status: BookingStatus.ACCEPTED,
        when: now + 4 * DAY,
        price: 1500,
        address: 'Managua, Reparto San Juan',
        latitude: 12.128,
        longitude: -86.27,
      },
      {
        title: 'Pintura de sala',
        status: BookingStatus.IN_PROGRESS,
        when: now + 1 * DAY,
        price: 2200,
        address: 'Masaya, Centro',
        latitude: 11.9744,
        longitude: -86.0941,
      },
      {
        title: 'Cambio de grifería',
        status: BookingStatus.COMPLETED,
        when: now - 3 * DAY,
        price: 600,
        address: 'Granada, Calle La Calzada',
        latitude: 11.929,
        longitude: -85.952,
        review: {
          rating: 5,
          comment: 'Excelente trabajo, muy puntual y profesional.',
        },
      },
      {
        title: 'Revisión de fuga',
        status: BookingStatus.CANCELLED,
        when: now - 1 * DAY,
        price: 500,
        address: 'Carazo, Jinotepe',
        latitude: 11.85,
        longitude: -86.199,
      },
    ];

    for (const s of samples) {
      const booking = await bookingRepo.save(
        bookingRepo.create({
          uuid: uuidv4(),
          clientId: client.id,
          professionalId: pro.id,
          serviceId: service?.id,
          title: s.title,
          status: s.status,
          description: `Reserva de prueba: ${s.title.toLowerCase()}.`,
          scheduledAt: new Date(s.when),
          address: s.address,
          latitude: s.latitude,
          longitude: s.longitude,
          totalPrice: s.price,
          // PIN de prueba para las reservas aceptadas (lo verá el cliente; el
          // profesional lo ingresa para iniciar). Fijo en 1234 para QA.
          startPin: s.status === BookingStatus.ACCEPTED ? '1234' : undefined,
        }),
      );

      if (s.review) {
        await reviewRepo.save(
          reviewRepo.create({
            uuid: uuidv4(),
            bookingId: booking.id,
            clientId: client.id,
            professionalId: pro.id,
            rating: s.review.rating,
            comment: s.review.comment,
          }),
        );
      }
    }

    console.log(
      `✅ Creadas ${samples.length} reservas de prueba para ${PRO_EMAIL}`,
    );
  } catch (error: any) {
    console.error('Error en seed de reservas:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
