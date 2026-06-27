import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AdminSubscriptionsKpiListener } from '../listeners/admin-subscriptions-kpi.listener';
import { AnalyticsAdminSubscriptionsKpi } from '../entities/analytics-admin-subscriptions-kpi.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { SubscriptionInvoice } from '../../subscriptions/entities/subscription-invoice.entity';
import { SubscriptionStatus } from '../../../utils/enums';

const mockInvoiceQB = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  getRawOne: jest.fn(),
};

const mockKpiRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockSubRepo = { count: jest.fn() };
const mockInvoiceRepo = { createQueryBuilder: jest.fn(() => mockInvoiceQB) };

describe('AdminSubscriptionsKpiListener → analytics_admin_subscriptions_kpis', () => {
  let listener: AdminSubscriptionsKpiListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockInvoiceQB.where.mockReturnThis();
    mockInvoiceQB.andWhere.mockReturnThis();
    mockInvoiceQB.select.mockReturnThis();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminSubscriptionsKpiListener,
        {
          provide: getRepositoryToken(AnalyticsAdminSubscriptionsKpi),
          useValue: mockKpiRepo,
        },
        { provide: getRepositoryToken(Subscription), useValue: mockSubRepo },
        {
          provide: getRepositoryToken(SubscriptionInvoice),
          useValue: mockInvoiceRepo,
        },
      ],
    }).compile();

    listener = module.get<AdminSubscriptionsKpiListener>(
      AdminSubscriptionsKpiListener,
    );
  });

  describe('handleSubscriptionChange (subscription.created / subscription.updated)', () => {
    it('crea la fila KPI cuando no existe registro previo', async () => {
      mockSubRepo.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3);
      mockInvoiceQB.getRawOne
        .mockResolvedValueOnce({ totalCollected: '1500.00' })
        .mockResolvedValueOnce({ mrr: '300.00' });
      mockKpiRepo.findOne.mockResolvedValue(null);

      await listener.handleSubscriptionChange({
        uuid: 'sub-1',
        status: SubscriptionStatus.ACTIVE,
      });

      expect(mockKpiRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          totalActiveSubscribers: 10,
          totalPastDueSubscribers: 2,
          totalCancelledSubscribers: 3,
          totalCollectedUsd: 1500,
          monthlyRecurringRevenue: 300,
        }),
      );
      expect(mockKpiRepo.save).toHaveBeenCalledTimes(1);
    });

    it('actualiza la fila existente con los nuevos conteos', async () => {
      const existingKpi = {
        totalActiveSubscribers: 5,
        totalPastDueSubscribers: 1,
        totalCancelledSubscribers: 1,
        monthlyRecurringRevenue: 100,
        totalCollectedUsd: 500,
      } as any;

      mockSubRepo.count
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(6);
      mockInvoiceQB.getRawOne
        .mockResolvedValueOnce({ totalCollected: '3000.00' })
        .mockResolvedValueOnce({ mrr: '600.00' });
      mockKpiRepo.findOne.mockResolvedValue(existingKpi);

      await listener.handleSubscriptionChange({
        uuid: 'sub-2',
        status: SubscriptionStatus.CANCELED,
      });

      expect(existingKpi.totalActiveSubscribers).toBe(20);
      expect(existingKpi.totalPastDueSubscribers).toBe(4);
      expect(existingKpi.totalCancelledSubscribers).toBe(6);
      expect(existingKpi.totalCollectedUsd).toBe(3000);
      expect(existingKpi.monthlyRecurringRevenue).toBe(600);
      expect(mockKpiRepo.save).toHaveBeenCalledWith(existingKpi);
    });

    it('maneja facturas sin datos (totalCollected nulo) como 0', async () => {
      mockSubRepo.count.mockResolvedValue(0);
      mockInvoiceQB.getRawOne
        .mockResolvedValueOnce({ totalCollected: null })
        .mockResolvedValueOnce({ mrr: null });
      mockKpiRepo.findOne.mockResolvedValue(null);

      await listener.handleSubscriptionChange({ uuid: 'sub-3' });

      expect(mockKpiRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          totalCollectedUsd: 0,
          monthlyRecurringRevenue: 0,
        }),
      );
    });
  });
});
