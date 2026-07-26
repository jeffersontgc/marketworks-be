import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));


import { BookingStatusListener } from '../listeners/booking-status.listener';
import { NotificationsService } from '../services/notifications.service';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus, NotificationType } from '../../utils/enums';

const HOUR_MS = 60 * 60 * 1000;

const mockBookingRepo = {
  findOne: jest.fn(),
  query: jest.fn(),
};

const mockNotificationsService = {
  notifyUser: jest.fn().mockResolvedValue(undefined),
};

const mockQueue = {
  add: jest.fn().mockResolvedValue(undefined),
};

/** Reserva base para los tests (48h en el futuro). */
const baseBooking = () => ({
  id: 10,
  uuid: 'booking-uuid',
  status: BookingStatus.PENDING,
  scheduledAt: new Date(Date.now() + 48 * HOUR_MS),
  clientId: 1,
  professionalId: 2,
  title: 'Trabajo',
  client: { uuid: 'client-uuid', firstname: 'María', lastname: 'Navarro' },
  professional: { uuid: 'pro-uuid', firstname: 'Juan', lastname: 'Pérez' },
  service: { title: 'Instalación de aire' },
  review: null,
});

describe('BookingStatusListener', () => {
  let listener: BookingStatusListener;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingStatusListener,
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: getQueueToken('notifications'), useValue: mockQueue },
      ],
    }).compile();

    listener = module.get(BookingStatusListener);
  });

  describe('booking.created (cliente da "Contratar")', () => {
    it('notifica al profesional y agenda el nudge de pendiente (3h)', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());

      await listener.handleBookingCreated({ uuid: 'booking-uuid' });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2, // profesional
          type: NotificationType.BOOKING,
          title: expect.stringContaining('María Navarro solicita sus servicios'),
          redirectUuid: 'booking-uuid',
        }),
      );
      expect(mockQueue.add).toHaveBeenCalledWith(
        'pending-nudge',
        { bookingUuid: 'booking-uuid' },
        expect.objectContaining({
          delay: 3 * HOUR_MS,
          jobId: 'nudge-booking-uuid',
        }),
      );
    });

    it('no hace nada si la reserva no existe', async () => {
      mockBookingRepo.findOne.mockResolvedValue(null);
      await listener.handleBookingCreated({ uuid: 'nope' });
      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('booking.updated → ACCEPTED', () => {
    it('notifica al cliente y agenda recordatorio 24h antes de la cita', async () => {
      const booking = { ...baseBooking(), status: BookingStatus.ACCEPTED };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.ACCEPTED,
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1, // cliente
          title: expect.stringContaining('Reserva aceptada'),
        }),
      );

      const [name, data, opts] = mockQueue.add.mock.calls[0];
      expect(name).toBe('booking-reminder');
      expect(data).toEqual({
        bookingUuid: 'booking-uuid',
        expectedAtMs: new Date(booking.scheduledAt).getTime(),
      });
      // Cita en 48h → recordatorio ≈ en 24h (tolerancia de 5s por ejecución).
      expect(opts.delay).toBeGreaterThan(24 * HOUR_MS - 5000);
      expect(opts.delay).toBeLessThanOrEqual(24 * HOUR_MS);
    });

    it('si falta menos de 24h, agenda el recordatorio 2h antes', async () => {
      const booking = {
        ...baseBooking(),
        scheduledAt: new Date(Date.now() + 10 * HOUR_MS),
      };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.ACCEPTED,
      });

      const opts = mockQueue.add.mock.calls[0][2];
      // 10h - 2h = recordatorio ≈ en 8h.
      expect(opts.delay).toBeGreaterThan(8 * HOUR_MS - 5000);
      expect(opts.delay).toBeLessThanOrEqual(8 * HOUR_MS);
    });

    it('si la cita es inminente (< 2h), NO agenda recordatorio', async () => {
      const booking = {
        ...baseBooking(),
        scheduledAt: new Date(Date.now() + 1 * HOUR_MS),
      };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.ACCEPTED,
      });

      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('booking.updated → ON_THE_WAY', () => {
    it('notifica al cliente con la instrucción del PIN', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.ON_THE_WAY,
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          title: expect.stringContaining('va en camino'),
          description: expect.stringContaining('PIN'),
        }),
      );
    });
  });

  describe('booking.updated → COMPLETED', () => {
    it('notifica al cliente y agenda recordatorio de calificar (24h)', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());
      mockBookingRepo.query.mockResolvedValue([{ c: 7 }]); // 7 no es hito

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.COMPLETED,
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          title: expect.stringContaining('Trabajo finalizado'),
        }),
      );
      expect(mockQueue.add).toHaveBeenCalledWith(
        'review-reminder',
        { bookingUuid: 'booking-uuid' },
        expect.objectContaining({
          delay: 24 * HOUR_MS,
          jobId: 'review-rem-booking-uuid',
        }),
      );
      // 7 trabajos → sin hito: solo la notificación al cliente.
      expect(mockNotificationsService.notifyUser).toHaveBeenCalledTimes(1);
    });

    it('celebra el hito con el profesional cuando el conteo es un hito (10)', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());
      mockBookingRepo.query.mockResolvedValue([{ c: 10 }]);

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.COMPLETED,
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2, // profesional
          type: NotificationType.SYSTEM,
          title: expect.stringContaining('10 trabajos completados'),
        }),
      );
    });
  });

  describe('booking.updated → CANCELLED (a la contraparte)', () => {
    it('si cancela el CLIENTE, notifica al profesional', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.CANCELLED,
        actorUuid: 'client-uuid',
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2,
          description: expect.stringContaining('María Navarro canceló'),
        }),
      );
    });

    it('si cancela el PROFESIONAL (o sin actor), notifica al cliente', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());

      await listener.handleBookingUpdated({
        uuid: 'booking-uuid',
        status: BookingStatus.CANCELLED,
        actorUuid: 'pro-uuid',
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 1 }),
      );
    });
  });

  it('IN_PROGRESS no genera notificación (el cliente está presente)', async () => {
    mockBookingRepo.findOne.mockResolvedValue(baseBooking());
    await listener.handleBookingUpdated({
      uuid: 'booking-uuid',
      status: BookingStatus.IN_PROGRESS,
    });
    expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
  });

  describe('review.created', () => {
    it('notifica al profesional respetando allow_reviews', async () => {
      await listener.handleReviewCreated({
        professionalId: 2,
        clientName: 'María Navarro',
        rating: 5,
        bookingUuid: 'booking-uuid',
      });

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2,
          type: NotificationType.REVIEW,
          title: expect.stringContaining('María Navarro le dejó una reseña'),
          pref: 'allow_reviews',
          redirectUuid: 'booking-uuid',
        }),
      );
    });
  });
});
