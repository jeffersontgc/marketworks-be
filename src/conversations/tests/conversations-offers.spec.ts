import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({ v4: () => 'mocked-uuid' }));

import { ConversationsService } from '../services/conversations.service';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { MessageFile } from '../entities/message-file.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { BookingStatus, MessageType, OfferStatus } from '../../utils/enums';

describe('ConversationsService: ofertas', () => {
  let service: ConversationsService;
  const mockMessageRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };
  const mockBookingRepo = { save: jest.fn((booking: object) => booking) };
  const mockUserRepo = { findOne: jest.fn() };
  const mockEventEmitter = { emit: jest.fn() };
  const mockNotifications = { notifyUser: jest.fn(() => Promise.resolve()) };
  const emptyRepo = {};

  const client = {
    id: '1',
    uuid: 'client-uuid',
    firstname: 'Ana',
    lastname: 'R',
  };

  const buildOffer = (
    overrides: {
      bookingStatus?: BookingStatus;
      isClosed?: boolean;
    } = {},
  ) => ({
    id: '50',
    uuid: 'offer-uuid',
    type: MessageType.OFFER,
    offerAmount: 900,
    offerStatus: OfferStatus.PENDING,
    sender: { id: '2', uuid: 'pro-uuid' },
    conversation: {
      uuid: 'conv-uuid',
      isClosed: overrides.isClosed ?? false,
      booking: {
        uuid: 'booking-uuid',
        status: overrides.bookingStatus ?? BookingStatus.PENDING,
        startPin: null,
      },
    },
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversationsService,
        { provide: getRepositoryToken(Conversation), useValue: emptyRepo },
        { provide: getRepositoryToken(Message), useValue: mockMessageRepo },
        { provide: getRepositoryToken(MessageFile), useValue: emptyRepo },
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(Service), useValue: emptyRepo },
        { provide: getRepositoryToken(UserAddress), useValue: emptyRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    service = module.get(ConversationsService);
    mockUserRepo.findOne.mockResolvedValue(client);
  });

  it('aceptar fija el precio, deja la reserva aceptada con PIN y avisa a la sala', async () => {
    const offer = buildOffer();
    mockMessageRepo.findOne.mockResolvedValue(offer);
    mockMessageRepo.update.mockResolvedValue({ affected: 1 });

    await service.respondToOffer('offer-uuid', 'client-uuid', true);

    // La actualización solo aplica si la oferta sigue PENDIENTE (atómica).
    expect(mockMessageRepo.update).toHaveBeenCalledWith(
      { id: '50', offerStatus: OfferStatus.PENDING },
      { offerStatus: OfferStatus.ACCEPTED },
    );
    expect(mockBookingRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: BookingStatus.ACCEPTED,
        totalPrice: 900,
        startPin: expect.stringMatching(/^\d{4}$/),
      }),
    );
    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      'conversation.offers.updated',
      {
        conversationUuid: 'conv-uuid',
        offers: [{ uuid: 'offer-uuid', offerStatus: OfferStatus.ACCEPTED }],
      },
    );
  });

  it('no acepta una oferta que ya no está pendiente (contraofertada o respondida)', async () => {
    // Regresión: se podía aceptar una oferta contraofertada o aceptar dos veces.
    mockMessageRepo.findOne.mockResolvedValue(buildOffer());
    mockMessageRepo.update.mockResolvedValue({ affected: 0 });

    await expect(
      service.respondToOffer('offer-uuid', 'client-uuid', true),
    ).rejects.toThrow(ConflictException);
    expect(mockBookingRepo.save).not.toHaveBeenCalled();
  });

  it('no reabre una reserva cancelada aceptando una oferta vieja', async () => {
    // Regresión: aceptar en una reserva CANCELADA la devolvía a ACEPTADA.
    mockMessageRepo.findOne.mockResolvedValue(
      buildOffer({ bookingStatus: BookingStatus.CANCELLED }),
    );

    await expect(
      service.respondToOffer('offer-uuid', 'client-uuid', true),
    ).rejects.toThrow(BadRequestException);
    expect(mockMessageRepo.update).not.toHaveBeenCalled();
  });

  it('no responde ofertas en un chat cerrado', async () => {
    mockMessageRepo.findOne.mockResolvedValue(buildOffer({ isClosed: true }));

    await expect(
      service.respondToOffer('offer-uuid', 'client-uuid', false),
    ).rejects.toThrow(BadRequestException);
  });

  it('un trabajo "en camino" no retrocede a aceptado al cerrar el precio', async () => {
    mockMessageRepo.findOne.mockResolvedValue(
      buildOffer({ bookingStatus: BookingStatus.ON_THE_WAY }),
    );
    mockMessageRepo.update.mockResolvedValue({ affected: 1 });

    await service.respondToOffer('offer-uuid', 'client-uuid', true);

    expect(mockBookingRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: BookingStatus.ON_THE_WAY,
        totalPrice: 900,
      }),
    );
    expect(mockEventEmitter.emit).not.toHaveBeenCalledWith(
      'booking.updated',
      expect.anything(),
    );
  });

  it('nadie responde su propia oferta', async () => {
    mockMessageRepo.findOne.mockResolvedValue(buildOffer());
    mockUserRepo.findOne.mockResolvedValue({ id: '2', uuid: 'pro-uuid' });

    await expect(
      service.respondToOffer('offer-uuid', 'pro-uuid', true),
    ).rejects.toThrow(BadRequestException);
  });
});
