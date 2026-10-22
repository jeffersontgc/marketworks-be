import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({ v4: () => 'mocked-uuid' }));

import { ConversationsService } from '../services/conversations.service';
import { ConversationsGateway } from '../gateways/conversations.gateway';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { MessageFile } from '../entities/message-file.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { MessageType } from '../../utils/enums';
import {
  consumeSocketQuota,
  SOCKET_RATE_RULES,
  type RateLimitedSocketEvent,
  type SocketRateWindow,
} from '../gateways/socket-rate-limit';

const conversation = {
  id: '10',
  uuid: 'conv-uuid',
  isClosed: false,
  clientId: '1',
  professionalId: '2',
  client: { id: '1', uuid: 'client-uuid' },
  professional: { id: '2', uuid: 'pro-uuid' },
};
const sender = {
  id: '1',
  uuid: 'client-uuid',
  firstname: 'Ana',
  lastname: 'R',
  pictureProfile: null,
};

describe('ConversationsService.sendMessage: tiempo real', () => {
  let service: ConversationsService;
  const mockConversationRepo = { findOne: jest.fn() };
  const mockMessageRepo = {
    create: jest.fn((message: object) => message),
    save: jest.fn((message: object) =>
      Promise.resolve({ ...message, id: '99', createdAt: new Date() }),
    ),
  };
  const mockUserRepo = { findOne: jest.fn() };
  const mockEventEmitter = { emit: jest.fn() };
  const mockNotifications = { notifyUser: jest.fn(() => Promise.resolve()) };
  const emptyRepo = {};

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversationsService,
        {
          provide: getRepositoryToken(Conversation),
          useValue: mockConversationRepo,
        },
        { provide: getRepositoryToken(Message), useValue: mockMessageRepo },
        { provide: getRepositoryToken(MessageFile), useValue: emptyRepo },
        { provide: getRepositoryToken(Booking), useValue: emptyRepo },
        { provide: getRepositoryToken(Service), useValue: emptyRepo },
        { provide: getRepositoryToken(UserAddress), useValue: emptyRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    service = module.get(ConversationsService);
    mockConversationRepo.findOne.mockResolvedValue(conversation);
    mockUserRepo.findOne.mockResolvedValue(sender);
  });

  it('publica el mensaje para la sala y los dos participantes, venga de donde venga', async () => {
    // Regresión: la mutación GraphQL guardaba el mensaje pero nadie lo veía
    // en tiempo real (solo el gateway emitía, y solo para envíos por socket).
    const saved = await service.sendMessage({
      conversationUuid: 'conv-uuid',
      senderUuid: 'client-uuid',
      messageType: MessageType.TEXT,
      content: 'hola',
    });

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      'conversation.message.created',
      {
        conversationUuid: 'conv-uuid',
        participantUuids: ['client-uuid', 'pro-uuid'],
        message: saved,
      },
    );
    expect(saved).toMatchObject({ messageText: 'hola', sender, files: [] });
  });
});

describe('ConversationsGateway: publicación de mensajes', () => {
  let gateway: ConversationsGateway;
  const roomEmit = jest.fn();
  const mockServer = { to: jest.fn(() => ({ emit: roomEmit })) };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversationsGateway,
        { provide: JwtService, useValue: {} },
        { provide: ConversationsService, useValue: {} },
      ],
    }).compile();
    gateway = module.get(ConversationsGateway);
    gateway.server = mockServer as never;
  });

  it('emite a la sala y a las salas personales sin datos privados del remitente', () => {
    // Regresión: `new_message` llevaba el User completo (hash del password,
    // email, teléfono, coordenadas) a la otra parte.
    gateway.handleMessageCreated({
      conversationUuid: 'conv-uuid',
      participantUuids: ['client-uuid', 'pro-uuid'],
      message: {
        uuid: 'msg-uuid',
        type: MessageType.TEXT,
        messageText: 'hola',
        isRead: false,
        createdAt: new Date('2026-10-21T10:00:00Z'),
        sender: {
          ...sender,
          password: '$2b$10$hash',
          email: 'ana@example.com',
          phone: '8888-8888',
          latitude: 12.1,
          longitude: -86.2,
        },
        files: [],
      } as unknown as Message,
    });

    expect(mockServer.to).toHaveBeenCalledWith('conv-uuid');
    expect(mockServer.to).toHaveBeenCalledWith([
      'user:client-uuid',
      'user:pro-uuid',
    ]);
    const [, emittedMessage] = roomEmit.mock.calls[0] as [
      string,
      { sender: Record<string, unknown> },
    ];
    expect(Object.keys(emittedMessage.sender).sort()).toEqual([
      'firstname',
      'lastname',
      'pictureProfile',
      'uuid',
    ]);
  });
});

describe('consumeSocketQuota', () => {
  it('admite hasta el límite por ventana y se renueva al pasar la ventana', () => {
    const windows = new Map<RateLimitedSocketEvent, SocketRateWindow>();
    const { limit, windowMs } = SOCKET_RATE_RULES.send_message;
    const startedAt = 1_000_000;

    const accepted = Array.from({ length: limit + 5 }, () =>
      consumeSocketQuota(windows, 'send_message', startedAt),
    ).filter(Boolean).length;

    expect(accepted).toBe(limit);
    expect(
      consumeSocketQuota(windows, 'send_message', startedAt + windowMs),
    ).toBe(true);
  });

  it('cada evento tiene su propio cupo', () => {
    const windows = new Map<RateLimitedSocketEvent, SocketRateWindow>();
    const { limit } = SOCKET_RATE_RULES.send_message;
    for (let i = 0; i < limit; i += 1) {
      consumeSocketQuota(windows, 'send_message', 0);
    }

    expect(consumeSocketQuota(windows, 'send_message', 0)).toBe(false);
    expect(consumeSocketQuota(windows, 'typing', 0)).toBe(true);
  });
});
