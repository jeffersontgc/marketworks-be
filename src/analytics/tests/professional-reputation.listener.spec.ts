import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProfessionalReputationListener } from '../listeners/professional-reputation.listener';
import { AnalyticsProfessionalReputation } from '../entities/analytics-professional-reputation.entity';
import { Review } from '../../bookings/entities/review.entity';
import { User } from '../../users/entities/user.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus } from '../../../utils/enums';

const mockQB = {
  leftJoin: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  addGroupBy: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  getRawOne: jest.fn(),
};

const mockReputationRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockReviewRepo = { find: jest.fn() };
const mockUserRepo = { findOne: jest.fn() };
const mockBookingRepo = { createQueryBuilder: jest.fn(() => mockQB) };

const professional: Partial<User> = {
  id: 9,
  uuid: 'pro-uuid-3',
  firstname: 'María',
  lastname: 'López',
};

describe('ProfessionalReputationListener → analytics_professional_reputation', () => {
  let listener: ProfessionalReputationListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQB.leftJoin.mockReturnThis();
    mockQB.where.mockReturnThis();
    mockQB.andWhere.mockReturnThis();
    mockQB.select.mockReturnThis();
    mockQB.addSelect.mockReturnThis();
    mockQB.groupBy.mockReturnThis();
    mockQB.addGroupBy.mockReturnThis();
    mockQB.orderBy.mockReturnThis();
    mockQB.limit.mockReturnThis();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfessionalReputationListener,
        {
          provide: getRepositoryToken(AnalyticsProfessionalReputation),
          useValue: mockReputationRepo,
        },
        { provide: getRepositoryToken(Review), useValue: mockReviewRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
      ],
    }).compile();

    listener = module.get<ProfessionalReputationListener>(
      ProfessionalReputationListener,
    );
  });

  describe('handleReviewCreated (review.created)', () => {
    it('NO hace nada si el profesional no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await listener.handleReviewCreated({ professionalUuid: 'ghost' });

      expect(mockReputationRepo.save).not.toHaveBeenCalled();
    });

    it('crea fila nueva con avgRating y fiveStarCount correctos', async () => {
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockReviewRepo.find.mockResolvedValue([
        { rating: 5 },
        { rating: 4 },
        { rating: 5 },
        { rating: 3 },
      ]);
      mockQB.getRawOne.mockResolvedValue(null);
      mockReputationRepo.findOne.mockResolvedValue(null);

      await listener.handleReviewCreated({ professionalUuid: 'pro-uuid-3' });

      expect(mockReputationRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          professionalId: 9,
          totalReviewsCount: 4,
          avgRating: 4.25,
          fiveStarCount: 2,
          mostProfitableServiceId: undefined,
          mostProfitableServiceName: undefined,
        }),
      );
      expect(mockReputationRepo.save).toHaveBeenCalledTimes(1);
    });

    it('avgRating = 0 cuando no hay reseñas', async () => {
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockReviewRepo.find.mockResolvedValue([]);
      mockQB.getRawOne.mockResolvedValue(null);
      mockReputationRepo.findOne.mockResolvedValue(null);

      await listener.handleReviewCreated({ professionalUuid: 'pro-uuid-3' });

      expect(mockReputationRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          avgRating: 0,
          totalReviewsCount: 0,
          fiveStarCount: 0,
        }),
      );
    });
  });

  describe('fiveStarCount', () => {
    it('cuenta correctamente solo las reseñas de 5 estrellas', async () => {
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockReviewRepo.find.mockResolvedValue([
        { rating: 1 },
        { rating: 2 },
        { rating: 5 },
        { rating: 5 },
        { rating: 5 },
      ]);
      mockQB.getRawOne.mockResolvedValue(null);
      mockReputationRepo.findOne.mockResolvedValue(null);

      await listener.handleReviewCreated({ professionalUuid: 'pro-uuid-3' });

      expect(mockReputationRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ fiveStarCount: 3 }),
      );
    });
  });

  describe('mostProfitableService', () => {
    it('almacena el servicio más rentable cuando existen bookings completados', async () => {
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockReviewRepo.find.mockResolvedValue([{ rating: 5 }]);
      mockQB.getRawOne.mockResolvedValue({
        serviceId: '42',
        serviceName: 'Instalación Eléctrica',
        totalRevenue: '9000',
      });
      mockReputationRepo.findOne.mockResolvedValue(null);

      await listener.handleReviewCreated({ professionalUuid: 'pro-uuid-3' });

      expect(mockReputationRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          mostProfitableServiceId: 42,
          mostProfitableServiceName: 'Instalación Eléctrica',
        }),
      );
    });
  });

  describe('actualiza fila existente', () => {
    it('sobreescribe avgRating, fiveStarCount y servicio rentable', async () => {
      const existingRow = {
        avgRating: 3.5,
        totalReviewsCount: 2,
        fiveStarCount: 0,
        mostProfitableServiceId: null,
        mostProfitableServiceName: null,
      } as any;

      mockUserRepo.findOne.mockResolvedValue(professional);
      mockReviewRepo.find.mockResolvedValue([
        { rating: 5 },
        { rating: 5 },
        { rating: 4 },
      ]);
      mockQB.getRawOne.mockResolvedValue({
        serviceId: '10',
        serviceName: 'Pintura',
        totalRevenue: '3000',
      });
      mockReputationRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleReviewCreated({ professionalUuid: 'pro-uuid-3' });

      expect(existingRow.totalReviewsCount).toBe(3);
      expect(existingRow.avgRating).toBeCloseTo(4.67);
      expect(existingRow.fiveStarCount).toBe(2);
      expect(existingRow.mostProfitableServiceName).toBe('Pintura');
      expect(mockReputationRepo.save).toHaveBeenCalledWith(existingRow);
    });
  });
});
