import source from '../../../ormconfig';
import { Booking } from '../../bookings/entities/booking.entity';
import { Review } from '../../bookings/entities/review.entity';
import { Service } from '../../services/entities/service.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
import { User } from '../../users/entities/user.entity';
import { BookingStatus } from '../../utils/enums';

const SEED_KEY = 'popular-bookings';
const TOTAL_BOOKINGS = 100;
const PROFESSIONAL_EMAIL_PATTERN = 'popular-professional+%@marketworks.test';
const CLIENT_EMAIL_PATTERN = 'popular-clients+%@marketworks.test';

const REVIEW_COMMENTS = [
  'Llegó puntual, explicó el trabajo y dejó todo limpio. Lo volvería a contratar.',
  'Muy buena atención. El servicio quedó bien hecho y el precio fue claro desde el inicio.',
  'Respondió rápido y resolvió el problema sin complicaciones. Recomendado.',
  'Trabajo ordenado y profesional. Me gustó que avisó cada paso antes de hacerlo.',
  'Cumplió con lo acordado y terminó en el tiempo estimado. Buena experiencia.',
  'Excelente trato, llevó sus herramientas y cuidó bien el espacio de trabajo.',
  'La comunicación fue clara y el resultado quedó mejor de lo esperado.',
  'Servicio confiable. Me dio recomendaciones útiles para evitar futuros problemas.',
  'Muy responsable, llegó a la hora acordada y dejó una garantía verbal del trabajo.',
  'Buen servicio en general. Fue amable, cuidadoso y resolvió lo solicitado.',
];

export function buildStatusPlan(): BookingStatus[] {
  return [
    ...Array.from({ length: 30 }, () => BookingStatus.PENDING),
    ...Array.from({ length: 25 }, () => BookingStatus.ACCEPTED),
    ...Array.from({ length: 20 }, () => BookingStatus.IN_PROGRESS),
    ...Array.from({ length: 15 }, () => BookingStatus.CANCELLED),
    ...Array.from({ length: 10 }, () => BookingStatus.COMPLETED),
  ];
}

export function shouldCreateReview(status: BookingStatus): boolean {
  return status === BookingStatus.COMPLETED;
}

export function pickClientIndex(bookingIndex: number, totalClients: number): number {
  return ((bookingIndex - 1) * 5) % totalClients + 1;
}

export function buildBookingTitle(serviceTitle: string, index: number): string {
  return `Popular booking #${String(index).padStart(3, '0')} - ${serviceTitle}`;
}

function scheduledDateFor(index: number, status: BookingStatus): Date {
  const base = new Date();
  const dayOffset =
    status === BookingStatus.COMPLETED || status === BookingStatus.CANCELLED
      ? -index
      : index % 21;
  base.setDate(base.getDate() + dayOffset);
  base.setHours(8 + (index % 8), index % 2 === 0 ? 0 : 30, 0, 0);
  return base;
}

function reviewRatingFor(index: number): number {
  return index % 4 === 0 ? 4 : 5;
}

async function loadProfessionals(): Promise<User[]> {
  return source.getRepository(User)
    .createQueryBuilder('user')
    .where('user.email LIKE :pattern', { pattern: PROFESSIONAL_EMAIL_PATTERN })
    .orderBy('user.email', 'ASC')
    .getMany();
}

async function loadClients(): Promise<User[]> {
  return source.getRepository(User)
    .createQueryBuilder('user')
    .where('user.email LIKE :pattern', { pattern: CLIENT_EMAIL_PATTERN })
    .orderBy('user.email', 'ASC')
    .getMany();
}

async function loadServicesByProfessional(): Promise<Map<number, Service[]>> {
  const services = await source.getRepository(Service).find({
    relations: { professional: true },
    where: { isActive: true },
    order: { title: 'ASC' },
  });
  const map = new Map<number, Service[]>();
  for (const service of services) {
    if (!service.professional?.email?.startsWith('popular-professional+')) continue;
    const list = map.get(service.professionalId) ?? [];
    list.push(service);
    map.set(service.professionalId, list);
  }
  return map;
}

async function loadDefaultAddressesByClient(): Promise<Map<number, UserAddress>> {
  const addresses = await source.getRepository(UserAddress).find({
    relations: { user: true },
    where: { isDefault: true },
    order: { id: 'ASC' },
  });
  const map = new Map<number, UserAddress>();
  for (const address of addresses) {
    if (!address.user?.email?.startsWith('popular-clients+')) continue;
    if (!map.has(address.userId)) map.set(address.userId, address);
  }
  return map;
}

async function clearExistingSeedBookings(): Promise<void> {
  await source.query(
    `DELETE FROM "reviews"
      WHERE "booking_id" IN (
        SELECT "id" FROM "bookings" WHERE "description" LIKE $1
      )`,
    [`${SEED_KEY}:%`],
  );
  await source.query('DELETE FROM "bookings" WHERE "description" LIKE $1', [
    `${SEED_KEY}:%`,
  ]);
}

function buildBookingDescription(service: Service, status: BookingStatus): string {
  return `${SEED_KEY}: Reserva demo ${status}. Cliente solicita "${service.title}" y requiere confirmacion de alcance antes de iniciar.`;
}

async function createReviewForBooking(
  booking: Booking,
  index: number,
): Promise<void> {
  await source.getRepository(Review).save(
    source.getRepository(Review).create({
      bookingId: booking.id,
      booking,
      clientId: booking.clientId,
      client: booking.client,
      professionalId: booking.professionalId,
      professional: booking.professional,
      rating: reviewRatingFor(index),
      comment: REVIEW_COMMENTS[(index - 1) % REVIEW_COMMENTS.length],
    }),
  );
}

export async function runPopularBookingsSeed(): Promise<void> {
  await source.initialize();

  try {
    const professionals = await loadProfessionals();
    const clients = await loadClients();
    const servicesByProfessional = await loadServicesByProfessional();
    const addressesByClient = await loadDefaultAddressesByClient();

    if (professionals.length < TOTAL_BOOKINGS) {
      throw new Error('Debe ejecutar primero db:seed:popular-professional.');
    }
    if (clients.length < 500) {
      throw new Error('Debe ejecutar primero db:seed:popular-clients.');
    }

    await clearExistingSeedBookings();

    const statuses = buildStatusPlan();
    const bookingRepo = source.getRepository(Booking);

    for (let index = 1; index <= TOTAL_BOOKINGS; index += 1) {
      const professional = professionals[index - 1];
      const client = clients[pickClientIndex(index, clients.length) - 1];
      const services = servicesByProfessional.get(professional.id) ?? [];
      const service = services[(index - 1) % services.length];
      const address = addressesByClient.get(client.id);
      const status = statuses[index - 1];

      if (!service) {
        throw new Error(`El profesional ${professional.email} no tiene servicios demo.`);
      }
      if (!address) {
        throw new Error(`El cliente ${client.email} no tiene direccion demo.`);
      }

      const scheduledAt = scheduledDateFor(index, status);
      const booking = await bookingRepo.save(
        bookingRepo.create({
          clientId: client.id,
          client,
          professionalId: professional.id,
          professional,
          serviceId: service.id,
          service,
          title: buildBookingTitle(service.title, index),
          description: buildBookingDescription(service, status),
          status,
          scheduledAt,
          address: `${address.label ?? 'Direccion'} - ${address.reference ?? ''}`,
          latitude: address.latitude,
          longitude: address.longitude,
          totalPrice: Number(service.basePrice ?? 750) + (index % 6) * 100,
          startPin:
            status === BookingStatus.ACCEPTED ||
            status === BookingStatus.IN_PROGRESS ||
            status === BookingStatus.COMPLETED
              ? String(1000 + index).slice(-4)
              : undefined,
          startedAt:
            status === BookingStatus.IN_PROGRESS ||
            status === BookingStatus.COMPLETED
              ? new Date(scheduledAt.getTime() + 30 * 60 * 1000)
              : undefined,
        }),
      );

      if (shouldCreateReview(status)) {
        await createReviewForBooking(booking, index);
      }

      if (index % 20 === 0) {
        console.log(`Creadas ${index}/${TOTAL_BOOKINGS} reservas demo...`);
      }
    }

    console.log(`✅ Seeder ${SEED_KEY}: ${TOTAL_BOOKINGS} reservas creadas.`);
    console.log('Estados: PENDING 30, ACCEPTED 25, IN_PROGRESS 20, CANCELLED 15, COMPLETED 10.');
    console.log('Reseñas creadas solo para reservas completadas.');
  } catch (error: any) {
    console.error(`Error en seed ${SEED_KEY}:`, error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

if (require.main === module) {
  void runPopularBookingsSeed();
}
