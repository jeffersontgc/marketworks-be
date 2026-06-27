import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProfessionalFinancialsListener } from '../listeners/professional-financials.listener';
import { AnalyticsProfessionalFinancial } from '../entities/analytics-professional-financial.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { User } from '../../users/entities/user.entity';
import { BookingStatus } from '../../../utils/enums';

const mockQB = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  getCount: jest.fn(),
  getRawOne: jest.fn(),
};

const mockFinancialRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockBookingRepo = {
  findOne: jest.fn(),
  count: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQB),
};
const mockUserRepo = {};

const professional: Partial<User> = {
  id: 5,
  uuid: 'pro-uuid-1',
  firstname: 'Ana',
  lastname: 'García',
};

describe('ProfessionalFinancialsListener → analytics_professional_financials', () => {
  let listener: ProfessionalFinancialsListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQB.where.mockReturnThis();
    mockQB.andWhere.mockReturnThis();
    mockQB.select.mockReturnThis();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfessionalFinancialsListener,
        {
          provide: getRepositoryToken(AnalyticsProfessionalFinancial),
          useValue: mockFinancialRepo,
        },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();

    listener = module.get<ProfessionalFinancialsListener>(
      ProfessionalFinancialsListener,
    );
  });

  describe('handleBookingUpdated — filtro de status', () => {
    it('NO procesa si el status es PENDING', async () => {
      await listener.handleBookingUpdated({
        uuid: 'b1',
        status: BookingStatus.PENDING,
      });
      expect(mockBookingRepo.findOne).not.toHaveBeenCalled();
    });

    it('NO procesa si el status es ACCEPTED', async () => {
      await listener.handleBookingUpdated({
        uuid: 'b1',
        status: BookingStatus.ACCEPTED,
      });
      expect(mockBookingRepo.findOne).not.toHaveBeenCalled();
    });

    it('procesa cuando el status es COMPLETED', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        uuid: 'b1',
        status: BookingStatus.COMPLETED,
        professional,
      });
      mockQB.getRawOne.mockResolvedValue({ total: '1000' });
      mockBookingRepo.count.mockResolvedValueOnce(5).mockResolvedValueOnce(1);
      mockQB.getCount.mockResolvedValue(2);
      mockFinancialRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b1',
        status: BookingStatus.COMPLETED,
      });

      expect(mockFinancialRepo.save).toHaveBeenCalledTimes(1);
    });

    it('procesa cuando el status es CANCELLED', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        uuid: 'b2',
        status: BookingStatus.CANCELLED,
        professional,
      });
      mockQB.getRawOne.mockResolvedValue({ total: '500' });
      mockBookingRepo.count.mockResolvedValue(0);
      mockQB.getCount.mockResolvedValue(0);
      mockFinancialRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b2',
        status: BookingStatus.CANCELLED,
      });

      expect(mockFinancialRepo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('recalculate — crea fila nueva', () => {
    it('crea registro con ingresos y conversión NIO→USD correctos', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        uuid: 'b3',
        status: BookingStatus.COMPLETED,
        professional,
      });
      mockQB.getRawOne.mockResolvedValue({ total: '2000' });
      mockBookingRepo.count.mockResolvedValueOnce(8).mockResolvedValueOnce(2);
      mockQB.getCount.mockResolvedValue(3);
      mockFinancialRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b3',
        status: BookingStatus.COMPLETED,
      });

      expect(mockFinancialRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          professionalId: 5,
          totalEarnedNio: 2000,
          totalEarnedUsd: 54,
          jobsCompletedCount: 8,
          jobsCancelledCount: 2,
          monthlyCompletedJobsCount: 3,
        }),
      );
    });
  });

  describe('recalculate — actualiza fila existente', () => {
    it('sobreescribe los valores anteriores con los nuevos acumulados', async () => {
      const existingRow = {
        totalEarnedNio: 500,
        totalEarnedUsd: 13.5,
        jobsCompletedCount: 3,
        jobsCancelledCount: 0,
        monthlyCompletedJobsCount: 1,
        lastWorkCompletedAt: null,
      } as any;

      mockBookingRepo.findOne.mockResolvedValue({
        uuid: 'b4',
        status: BookingStatus.COMPLETED,
        professional,
      });
      mockQB.getRawOne.mockResolvedValue({ total: '3000' });
      mockBookingRepo.count.mockResolvedValueOnce(10).mockResolvedValueOnce(1);
      mockQB.getCount.mockResolvedValue(4);
      mockFinancialRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleBookingUpdated({
        uuid: 'b4',
        status: BookingStatus.COMPLETED,
      });

      expect(existingRow.totalEarnedNio).toBe(3000);
      expect(existingRow.jobsCompletedCount).toBe(10);
      expect(existingRow.jobsCancelledCount).toBe(1);
      expect(existingRow.monthlyCompletedJobsCount).toBe(4);
      expect(existingRow.lastWorkCompletedAt).toBeInstanceOf(Date);
      expect(mockFinancialRepo.save).toHaveBeenCalledWith(existingRow);
    });
  });

  describe('manejo de errores', () => {
    it('NO lanza excepción si el booking no tiene profesional', async () => {
      mockBookingRepo.findOne.mockResolvedValue({
        uuid: 'b5',
        status: BookingStatus.COMPLETED,
        professional: null,
      });

      await expect(
        listener.handleBookingUpdated({
          uuid: 'b5',
          status: BookingStatus.COMPLETED,
        }),
      ).resolves.not.toThrow();

      expect(mockFinancialRepo.save).not.toHaveBeenCalled();
    });
  });
});
