import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));


import { SubscriptionListener } from '../listeners/subscription.listener';
import { NotificationsService } from '../services/notifications.service';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { NotificationType } from '../../utils/enums';

const DAY_MS = 24 * 60 * 60 * 1000;

const mockNotificationsService = {
  notifyUser: jest.fn().mockResolvedValue(undefined),
};

const mockSubRepo = {
  findOne: jest.fn(),
};

const mockQueue = {
  add: jest.fn().mockResolvedValue(undefined),
};

describe('SubscriptionListener', () => {
  let listener: SubscriptionListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionListener,
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: getRepositoryToken(Subscription), useValue: mockSubRepo },
        { provide: getQueueToken('notifications'), useValue: mockQueue },
      ],
    }).compile();
    listener = module.get(SubscriptionListener);
  });

  it('pago fallido → notifica al profesional (tipo SYSTEM)', async () => {
    await listener.handlePaymentFailed({ uuid: 'sub-uuid', userId: 5 });

    expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 5,
        type: NotificationType.SYSTEM,
        title: expect.stringContaining('No pudimos cobrar su plan Pro'),
      }),
    );
  });

  it('suscripción vencida → notifica al profesional', async () => {
    await listener.handleCanceled({ uuid: 'sub-uuid', userId: 5 });

    expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 5,
        type: NotificationType.SYSTEM,
        title: expect.stringContaining('Su plan Pro venció'),
      }),
    );
  });

  it('sin userId en el payload → no notifica (payload legado)', async () => {
    await listener.handlePaymentFailed({ uuid: 'sub-uuid' });
    await listener.handleCanceled({ uuid: 'sub-uuid' });
    expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
  });

  describe('recordatorio de renovación (por vencer)', () => {
    it('al activarse/renovarse agenda el job 3 días antes del fin de período', async () => {
      const endMs = Date.now() + 30 * DAY_MS;
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        currentPeriodEnd: new Date(endMs),
      });

      await listener.scheduleRenewalReminder({ uuid: 'sub-uuid' });

      const [name, data, opts] = mockQueue.add.mock.calls[0];
      expect(name).toBe('subscription-renewal-reminder');
      expect(data).toEqual({ subscriptionUuid: 'sub-uuid', expectedEndMs: endMs });
      // ≈ 27 días de delay (tolerancia 5s) y jobId único por ciclo.
      expect(opts.delay).toBeGreaterThan(27 * DAY_MS - 5000);
      expect(opts.delay).toBeLessThanOrEqual(27 * DAY_MS);
      expect(opts.jobId).toBe(`sub-renew-sub-uuid-${endMs}`);
    });

    it('si faltan menos de 3 días, agenda 1 día antes', async () => {
      const endMs = Date.now() + 2 * DAY_MS;
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        currentPeriodEnd: new Date(endMs),
      });

      await listener.scheduleRenewalReminder({ uuid: 'sub-uuid' });

      const opts = mockQueue.add.mock.calls[0][2];
      expect(opts.delay).toBeGreaterThan(1 * DAY_MS - 5000);
      expect(opts.delay).toBeLessThanOrEqual(1 * DAY_MS);
    });

    it('si el período ya está encima (< 1 día) NO agenda nada', async () => {
      mockSubRepo.findOne.mockResolvedValue({
        uuid: 'sub-uuid',
        currentPeriodEnd: new Date(Date.now() + 12 * 60 * 60 * 1000),
      });

      await listener.scheduleRenewalReminder({ uuid: 'sub-uuid' });

      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('sin currentPeriodEnd no agenda nada', async () => {
      mockSubRepo.findOne.mockResolvedValue({ uuid: 'sub-uuid', currentPeriodEnd: null });
      await listener.scheduleRenewalReminder({ uuid: 'sub-uuid' });
      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });
});
