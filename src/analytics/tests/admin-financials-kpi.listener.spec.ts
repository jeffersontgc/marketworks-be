import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AdminFinancialsKpiListener } from '../listeners/admin-financials-kpi.listener';
import { AnalyticsAdminFinancialsKpi } from '../entities/analytics-admin-financials-kpi.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Work } from '../../works/entities/work.entity';
import { BookingStatus } from '../../../utils/enums';

const mockQB = {
  leftJoin: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  getRawMany: jest.fn(),
};

const mockFinancialsRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};

const mockBookingRepo = {
  findOne: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQB),
};

const mockWorkRepo = {};

describe('AdminFinancialsKpiListener → analytics_admin_financials_kpis', () => {
  let listener: AdminFinancialsKpiListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQB.leftJoin.mockReturnThis();
    mockQB.where.mockReturnThis();
    mockQB.andWhere.mockReturnThis();
    mockQB.select.mockReturnThis();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminFinancialsKpiListener,
        {
          provide: getRepositoryToken(AnalyticsAdminFinancialsKpi),
          useValue: mockFinancialsRepo,
        },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(Work), useValue: mockWorkRepo },
      ],
    }).compile();

    listener = module.get<AdminFinancialsKpiListener>(
      AdminFinancialsKpiListener,
    );
  });

  describe('handleBookingUpdated', () => {
    it('NO procesa cuando el status no es COMPLETED', async () => {
      await listener.handleBookingUpdated({
        uuid: 'abc',
        status: BookingStatus.PENDING,
      });
      expect(mockBookingRepo.findOne).not.toHaveBeenCalled();
    });

    it('NO procesa cuando el status es CANCELLED', async () => {
      await listener.handleBookingUpdated({
        uuid: 'abc',
        status: BookingStatus.CANCELLED,
      });
      expect(mockBookingRepo.findOne).not.toHaveBeenCalled();
    });

    it('NO actualiza si el booking no existe', async () => {
      mockBookingRepo.findOne.mockResolvedValue(null);
      await listener.handleBookingUpdated({
        uuid: 'ghost',
        status: BookingStatus.COMPLETED,
      });
      expect(mockFinancialsRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('recalculateForBooking — fila nueva (sin tipo de oficio)', () => {
    it('crea un nuevo KPI row cuando no existe registro previo', async () => {
      const booking = {
        uuid: 'b1',
        status: BookingStatus.COMPLETED,
        professional: { workType: null },
      };
      mockBookingRepo.findOne.mockResolvedValue(booking);
      mockQB.getRawMany.mockResolvedValue([{ price: '500' }, { price: '300' }]);
      mockFinancialsRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b1',
        status: BookingStatus.COMPLETED,
      });

      expect(mockFinancialsRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          workName: 'Sin categoría',
          totalRevenueNio: 800,
          totalRevenueUsd: expect.any(Number),
          averageBookingPrice: 400,
          totalCompletedJobs: 2,
        }),
      );
      expect(mockFinancialsRepo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('recalculateForBooking — actualiza fila existente', () => {
    it('actualiza un KPI row existente con el nuevo acumulado', async () => {
      const workType = { id: 7, name: 'Electricista' };
      const booking = {
        uuid: 'b2',
        status: BookingStatus.COMPLETED,
        professional: { workType },
      };
      const existingKpi = {
        totalRevenueNio: 100,
        totalRevenueUsd: 2.7,
        averageBookingPrice: 100,
        totalCompletedJobs: 1,
        lastTransactionAt: null,
      } as any;

      mockBookingRepo.findOne.mockResolvedValue(booking);
      mockQB.getRawMany.mockResolvedValue([
        { price: '100' },
        { price: '200' },
        { price: '300' },
      ]);
      mockFinancialsRepo.findOne.mockResolvedValue(existingKpi);

      await listener.handleBookingUpdated({
        uuid: 'b2',
        status: BookingStatus.COMPLETED,
      });

      expect(existingKpi.totalRevenueNio).toBe(600);
      expect(existingKpi.totalCompletedJobs).toBe(3);
      expect(existingKpi.averageBookingPrice).toBe(200);
      expect(mockFinancialsRepo.save).toHaveBeenCalledWith(existingKpi);
    });
  });

  describe('conversión NIO → USD', () => {
    it('aplica el ratio 0.027 correctamente', async () => {
      const booking = {
        uuid: 'b3',
        status: BookingStatus.COMPLETED,
        professional: { workType: null },
      };
      mockBookingRepo.findOne.mockResolvedValue(booking);
      mockQB.getRawMany.mockResolvedValue([{ price: '1000' }]);
      mockFinancialsRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b3',
        status: BookingStatus.COMPLETED,
      });

      expect(mockFinancialsRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ totalRevenueUsd: 27 }),
      );
    });
  });
});
