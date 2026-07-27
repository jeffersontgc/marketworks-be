import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Job } from 'bullmq';
jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));


import { FollowersFanoutProcessor } from '../processors/followers-fanout.processor';
import { NotificationsService } from '../services/notifications.service';
import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { PushService } from '../push/push.service';
import { BookingStatus, NotificationType } from '../../utils/enums';

const HOUR_MS = 60 * 60 * 1000;

const mockNotifRepo = {
  query: jest.fn(),
  insert: jest.fn().mockResolvedValue(undefined),
  create: jest.fn((dto) => dto),
};
const mockUserRepo = { findOne: jest.fn() };
const mockServiceRepo = { findOne: jest.fn() };
const mockBookingRepo = { findOne: jest.fn() };
const mockSubRepo = { findOne: jest.fn() };
const mockPushService = { sendToTokens: jest.fn().mockResolvedValue(undefined) };
const mockNotificationsService = { notifyUser: jest.fn().mockResolvedValue(undefined) };

const job = (name: string, data: unknown) => ({ name, data }) as Job;

const baseBooking = () => ({
  id: 10,
  uuid: 'booking-uuid',
  status: BookingStatus.PENDING,
  scheduledAt: new Date(Date.now() + 24 * HOUR_MS),
  clientId: 1,
  professionalId: 2,
  title: 'Trabajo',
  client: { firstname: 'María', lastname: 'Navarro' },
  professional: { firstname: 'Juan', lastname: 'Pérez' },
  service: { title: 'Instalación de aire' },
  review: null,
});

describe('FollowersFanoutProcessor', () => {
  let processor: FollowersFanoutProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockNotifRepo.query.mockResolvedValue([]); // default: sin filas

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FollowersFanoutProcessor,
        { provide: getRepositoryToken(Notification), useValue: mockNotifRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(Service), useValue: mockServiceRepo },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(Subscription), useValue: mockSubRepo },
        { provide: PushService, useValue: mockPushService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    processor = module.get(FollowersFanoutProcessor);
  });

  describe('pending-nudge (reserva sin responder)', () => {
    it('notifica al profesional si la solicitud sigue PENDIENTE', async () => {
      mockBookingRepo.findOne.mockResolvedValue(baseBooking());

      await processor.process(job('pending-nudge', { bookingUuid: 'booking-uuid' }));

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2,
          title: expect.stringContaining('María Navarro sigue esperando'),
          redirectUuid: 'booking-uuid',
        }),
      );
    });

    it('NO notifica si la reserva ya fue respondida (aceptada)', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        ...baseBooking(),
        status: BookingStatus.ACCEPTED,
      });

      await processor.process(job('pending-nudge', { bookingUuid: 'booking-uuid' }));

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('booking-reminder (recordatorio de cita)', () => {
    it('notifica a cliente Y profesional si la cita sigue vigente', async () => {
      const booking = { ...baseBooking(), status: BookingStatus.ACCEPTED };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await processor.process(
        job('booking-reminder', {
          bookingUuid: 'booking-uuid',
          expectedAtMs: new Date(booking.scheduledAt).getTime(),
        }),
      );

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledTimes(2);
      const userIds = mockNotificationsService.notifyUser.mock.calls.map(
        (c: any[]) => c[0].userId,
      );
      expect(userIds).toEqual(expect.arrayContaining([1, 2]));
    });

    it('NO notifica si la cita fue REPROGRAMADA (fecha distinta a la agendada)', async () => {
      const booking = { ...baseBooking(), status: BookingStatus.ACCEPTED };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await processor.process(
        job('booking-reminder', {
          bookingUuid: 'booking-uuid',
          // El recordatorio se agendó para otra fecha (> 1 min de diferencia).
          expectedAtMs: new Date(booking.scheduledAt).getTime() - 2 * HOUR_MS,
        }),
      );

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });

    it('NO notifica si la reserva ya no está aceptada (cancelada)', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        ...baseBooking(),
        status: BookingStatus.CANCELLED,
      });

      await processor.process(
        job('booking-reminder', { bookingUuid: 'booking-uuid', expectedAtMs: 1 }),
      );

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('review-reminder (recordatorio de calificar)', () => {
    it('notifica al cliente si el trabajo terminó y NO hay reseña', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        ...baseBooking(),
        status: BookingStatus.COMPLETED,
        review: null,
      });

      await processor.process(job('review-reminder', { bookingUuid: 'booking-uuid' }));

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          title: expect.stringContaining('¿Cómo le fue con Juan Pérez?'),
        }),
      );
    });

    it('NO notifica si el cliente ya dejó reseña', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        ...baseBooking(),
        status: BookingStatus.COMPLETED,
        review: { rating: 5 },
      });

      await processor.process(job('review-reminder', { bookingUuid: 'booking-uuid' }));

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('subscription-renewal-reminder (plan Pro por vencer)', () => {
    const endMs = Date.now() + 3 * 24 * HOUR_MS;

    it('notifica renovación próxima si la suscripción sigue activa', async () => {
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        userId: 5,
        status: 'active',
        currentPeriodEnd: new Date(endMs),
        cancelAtPeriodEnd: false,
      });

      await processor.process(
        job('subscription-renewal-reminder', {
          subscriptionUuid: 'sub-uuid',
          expectedEndMs: endMs,
        }),
      );

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 5,
          type: NotificationType.SYSTEM,
          title: expect.stringContaining('se renueva'),
        }),
      );
    });

    it('con cancelAtPeriodEnd avisa que VENCE (no que se renueva)', async () => {
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        userId: 5,
        status: 'active',
        currentPeriodEnd: new Date(endMs),
        cancelAtPeriodEnd: true,
      });

      await processor.process(
        job('subscription-renewal-reminder', {
          subscriptionUuid: 'sub-uuid',
          expectedEndMs: endMs,
        }),
      );

      expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
        expect.objectContaining({ title: expect.stringContaining('vence') }),
      );
    });

    it('NO notifica si la suscripción ya no está activa', async () => {
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        userId: 5,
        status: 'canceled',
        currentPeriodEnd: new Date(endMs),
        cancelAtPeriodEnd: false,
      });

      await processor.process(
        job('subscription-renewal-reminder', {
          subscriptionUuid: 'sub-uuid',
          expectedEndMs: endMs,
        }),
      );

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });

    it('NO notifica si el período cambió (ya renovó antes del recordatorio)', async () => {
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        userId: 5,
        status: 'active',
        currentPeriodEnd: new Date(endMs + 30 * 24 * HOUR_MS),
        cancelAtPeriodEnd: false,
      });

      await processor.process(
        job('subscription-renewal-reminder', {
          subscriptionUuid: 'sub-uuid',
          expectedEndMs: endMs,
        }),
      );

      expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('promo-followers (fan-out por lotes a seguidores)', () => {
    it('inserta notificaciones in-app en bloque y envía push del lote', async () => {
      mockUserRepo.findOne.mockResolvedValue({
        id: 2,
        firstname: 'Juan',
        lastname: 'Pérez',
        pictureProfile: null,
      });
      mockServiceRepo.findOne.mockResolvedValue({
        id: 30,
        uuid: 'svc-uuid',
        title: 'Instalación de aire',
        basePrice: 1000,
        promoPrice: 700,
        promoEndAt: new Date(Date.now() + 48 * HOUR_MS),
        photo: null,
      });
      // Un solo lote con 2 seguidores (uno con token, otro sin).
      mockNotifRepo.query.mockResolvedValueOnce([
        { uf_id: '1', follower_id: '100', token: 'ExponentPushToken[a]' },
        { uf_id: '2', follower_id: '101', token: null },
      ]);

      await processor.process(
        job('promo-followers', { professionalId: 2, serviceId: 30 }),
      );

      // Bulk insert con las 2 notificaciones in-app.
      expect(mockNotifRepo.insert).toHaveBeenCalledTimes(1);
      expect(mockNotifRepo.insert.mock.calls[0][0]).toHaveLength(2);

      // Push del lote con el título de promo y el descuento en el cuerpo.
      const [tokens, title, body] = mockPushService.sendToTokens.mock.calls[0];
      expect(tokens).toEqual(['ExponentPushToken[a]', null]);
      expect(title).toContain('lanzó una promoción');
      expect(body).toContain('−30%');
    });

    it('también notifica a quienes GUARDARON el servicio (texto de favorito)', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 2, firstname: 'Juan', lastname: 'Pérez' });
      mockServiceRepo.findOne.mockResolvedValue({
        id: 30,
        uuid: 'svc-uuid',
        title: 'Instalación de aire',
        basePrice: 1000,
        promoPrice: 700,
        promoEndAt: new Date(Date.now() + 48 * HOUR_MS),
        photo: null,
      });
      // 1ª query: seguidores (vacío) · 2ª query: favoritos (1 usuario).
      mockNotifRepo.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { f_id: '1', user_id: '200', token: 'ExponentPushToken[b]' },
        ]);

      await processor.process(
        job('promo-followers', { professionalId: 2, serviceId: 30 }),
      );

      expect(mockNotifRepo.insert).toHaveBeenCalledTimes(1);
      const inserted = mockNotifRepo.insert.mock.calls[0][0];
      expect(inserted).toHaveLength(1);
      expect(inserted[0].title).toContain('entró en promoción');
      expect(inserted[0].userId).toBe(200);
    });

    it('sin seguidores no inserta ni envía nada', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 2, firstname: 'J', lastname: 'P' });
      mockServiceRepo.findOne.mockResolvedValue({
        id: 30,
        uuid: 'svc-uuid',
        title: 'X',
      });
      mockNotifRepo.query.mockResolvedValueOnce([]);

      await processor.process(
        job('promo-followers', { professionalId: 2, serviceId: 30 }),
      );

      expect(mockNotifRepo.insert).not.toHaveBeenCalled();
      expect(mockPushService.sendToTokens).not.toHaveBeenCalled();
    });
  });
});
