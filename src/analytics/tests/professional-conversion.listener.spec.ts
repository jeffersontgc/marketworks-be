import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProfessionalConversionListener } from '../listeners/professional-conversion.listener';
import { AnalyticsProfessionalConversion } from '../entities/analytics-professional-conversion.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { User } from '../../users/entities/user.entity';
import { BookingStatus } from '../../../utils/enums';

const mockConversionRepo = {
  findOne: jest.fn(),
  create: jest.fn((dto) => dto),
  save: jest.fn(),
};
const mockConversationRepo = {
  findOne: jest.fn(),
  count: jest.fn(),
};
const mockBookingRepo = {
  findOne: jest.fn(),
  count: jest.fn(),
};
const mockUserRepo = { findOne: jest.fn() };

const professional: Partial<User> = {
  id: 3,
  uuid: 'pro-uuid-2',
  firstname: 'Luis',
  lastname: 'Ramos',
};

describe('ProfessionalConversionListener → analytics_professional_conversion', () => {
  let listener: ProfessionalConversionListener;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfessionalConversionListener,
        {
          provide: getRepositoryToken(AnalyticsProfessionalConversion),
          useValue: mockConversionRepo,
        },
        {
          provide: getRepositoryToken(Conversation),
          useValue: mockConversationRepo,
        },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();

    listener = module.get<ProfessionalConversionListener>(
      ProfessionalConversionListener,
    );
  });

  describe('handleConversationCreated (conversation.created)', () => {
    it('crea fila nueva con chatsOpenedCount = 1 al abrir el primer chat', async () => {
      mockConversationRepo.findOne
        .mockResolvedValueOnce({ uuid: 'conv-1', professional })
        .mockResolvedValueOnce(null);
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockConversationRepo.count.mockResolvedValue(1);
      mockBookingRepo.count.mockResolvedValue(0);
      mockConversionRepo.findOne.mockResolvedValue(null);

      await listener.handleConversationCreated({ uuid: 'conv-1' });

      expect(mockConversionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          professionalId: 3,
          chatsOpenedCount: 1,
          offersAcceptedCount: 0,
          chatToBookingRate: 0,
        }),
      );
      expect(mockConversionRepo.save).toHaveBeenCalledTimes(1);
    });

    it('NO procesa si la conversación no tiene profesional', async () => {
      mockConversationRepo.findOne.mockResolvedValue({
        uuid: 'conv-x',
        professional: null,
      });

      await listener.handleConversationCreated({ uuid: 'conv-x' });

      expect(mockConversionRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('handleBookingUpdated (booking.updated → COMPLETED)', () => {
    it('NO procesa si el status no es COMPLETED', async () => {
      await listener.handleBookingUpdated({
        uuid: 'b1',
        status: BookingStatus.PENDING,
      });
      expect(mockBookingRepo.findOne).not.toHaveBeenCalled();
    });

    it('incrementa offersAcceptedCount y recalcula chatToBookingRate', async () => {
      mockBookingRepo.findOne.mockResolvedValue({ uuid: 'b2', professional });
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockConversationRepo.count.mockResolvedValue(4);
      mockBookingRepo.count.mockResolvedValue(2);
      mockConversationRepo.findOne.mockResolvedValue({ createdAt: new Date() });
      mockConversionRepo.findOne.mockResolvedValue(null);

      await listener.handleBookingUpdated({
        uuid: 'b2',
        status: BookingStatus.COMPLETED,
      });

      expect(mockConversionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          chatsOpenedCount: 4,
          offersAcceptedCount: 2,
          chatToBookingRate: 50,
        }),
      );
    });
  });

  describe('chatToBookingRate', () => {
    it('es 0 cuando no hay chats abiertos', async () => {
      mockConversationRepo.findOne
        .mockResolvedValueOnce({ uuid: 'conv-2', professional })
        .mockResolvedValueOnce(null);
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockConversationRepo.count.mockResolvedValue(0);
      mockBookingRepo.count.mockResolvedValue(0);
      mockConversionRepo.findOne.mockResolvedValue(null);

      await listener.handleConversationCreated({ uuid: 'conv-2' });

      expect(mockConversionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ chatToBookingRate: 0 }),
      );
    });

    it('calcula correctamente con múltiples bookings completados', async () => {
      mockConversationRepo.findOne
        .mockResolvedValueOnce({ uuid: 'conv-3', professional })
        .mockResolvedValueOnce({ createdAt: new Date() });
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockConversationRepo.count.mockResolvedValue(10);
      mockBookingRepo.count.mockResolvedValue(7);
      mockConversionRepo.findOne.mockResolvedValue(null);

      await listener.handleConversationCreated({ uuid: 'conv-3' });

      expect(mockConversionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ chatToBookingRate: 70 }),
      );
    });

    it('actualiza fila existente con nueva tasa', async () => {
      const existingRow = {
        chatsOpenedCount: 5,
        offersAcceptedCount: 2,
        chatToBookingRate: 40,
      } as any;

      mockConversationRepo.findOne
        .mockResolvedValueOnce({ uuid: 'conv-4', professional })
        .mockResolvedValueOnce({ createdAt: new Date() });
      mockUserRepo.findOne.mockResolvedValue(professional);
      mockConversationRepo.count.mockResolvedValue(6);
      mockBookingRepo.count.mockResolvedValue(3);
      mockConversionRepo.findOne.mockResolvedValue(existingRow);

      await listener.handleConversationCreated({ uuid: 'conv-4' });

      expect(existingRow.chatsOpenedCount).toBe(6);
      expect(existingRow.offersAcceptedCount).toBe(3);
      expect(existingRow.chatToBookingRate).toBeCloseTo(50);
      expect(mockConversionRepo.save).toHaveBeenCalledWith(existingRow);
    });
  });
});
