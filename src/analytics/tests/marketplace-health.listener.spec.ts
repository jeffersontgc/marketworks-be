import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MarketplaceHealthListener } from '../listeners/marketplace-health.listener';
import { AnalyticsAdminMarketplaceHealth } from '../entities/analytics-admin-marketplace-health.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { BookingStatus } from '../../../utils/enums';

const mockHealthRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockUserRepo = { count: jest.fn() };
const mockServiceRepo = { count: jest.fn() };
const mockConversationRepo = { count: jest.fn() };
const mockBookingRepo = { count: jest.fn() };

describe('MarketplaceHealthListener → analytics_admin_marketplace_health', () => {
  let listener: MarketplaceHealthListener;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MarketplaceHealthListener,
        {
          provide: getRepositoryToken(AnalyticsAdminMarketplaceHealth),
          useValue: mockHealthRepo,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(Service), useValue: mockServiceRepo },
        {
          provide: getRepositoryToken(Conversation),
          useValue: mockConversationRepo,
        },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
      ],
    }).compile();

    listener = module.get<MarketplaceHealthListener>(MarketplaceHealthListener);
  });

  describe('handleUserChange (user.created / user.deleted)', () => {
    it('crea una fila nueva si no existe ningún registro de salud', async () => {
      mockUserRepo.count.mockResolvedValue(10);
      mockServiceRepo.count.mockResolvedValue(5);
      mockConversationRepo.count.mockResolvedValue(8);
      mockBookingRepo.count
        .mockResolvedValueOnce(3) // PENDING
        .mockResolvedValueOnce(1) // CANCELLED
        .mockResolvedValueOnce(4); // COMPLETED
      mockHealthRepo.findOne.mockResolvedValue(null);

      await listener.handleUserChange();

      expect(mockHealthRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          totalRegisteredUsers: 10,
          totalActiveServices: 5,
          totalChatsOpened: 8,
          totalBookingsPending: 3,
          totalBookingsCancelled: 1,
          totalBookingsCompleted: 4,
          conversionRate: 50,
        }),
      );
      expect(mockHealthRepo.save).toHaveBeenCalledTimes(1);
    });

    it('actualiza la fila existente cuando ya hay un registro', async () => {
      const existingRow = { totalRegisteredUsers: 5, id: 1 } as any;
      mockUserRepo.count.mockResolvedValue(12);
      mockServiceRepo.count.mockResolvedValue(7);
      mockConversationRepo.count.mockResolvedValue(20);
      mockBookingRepo.count
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(10);
      mockHealthRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleUserChange();

      expect(existingRow.totalRegisteredUsers).toBe(12);
      expect(existingRow.totalActiveServices).toBe(7);
      expect(existingRow.conversionRate).toBe(50);
      expect(mockHealthRepo.save).toHaveBeenCalledWith(existingRow);
    });

    it('calcula conversionRate = 0 cuando no hay conversaciones', async () => {
      mockUserRepo.count.mockResolvedValue(3);
      mockServiceRepo.count.mockResolvedValue(2);
      mockConversationRepo.count.mockResolvedValue(0);
      mockBookingRepo.count.mockResolvedValue(0);
      mockHealthRepo.findOne.mockResolvedValue(null);

      await listener.handleUserChange();

      expect(mockHealthRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ conversionRate: 0 }),
      );
    });
  });

  describe('handleBookingChange (booking.created / booking.updated)', () => {
    it('llama a updateMarketplaceHealth al recibir el evento', async () => {
      mockUserRepo.count.mockResolvedValue(1);
      mockServiceRepo.count.mockResolvedValue(1);
      mockConversationRepo.count.mockResolvedValue(1);
      mockBookingRepo.count.mockResolvedValue(1);
      mockHealthRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingChange();

      expect(mockHealthRepo.save).toHaveBeenCalledTimes(1);
    });
  });
});
