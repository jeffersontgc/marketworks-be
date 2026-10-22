import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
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
import { ConversationType, UserRole } from '../../utils/enums';

describe('ConversationsService: control de acceso', () => {
  let service: ConversationsService;
  const mockConversationRepo = { findOne: jest.fn() };
  const mockMessageRepo = { findOne: jest.fn() };
  const emptyRepo = {};

  const serviceConversation = {
    uuid: 'conv-uuid',
    type: ConversationType.SERVICE,
    client: { uuid: 'client-uuid' },
    professional: { uuid: 'pro-uuid' },
  };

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
        { provide: getRepositoryToken(User), useValue: emptyRepo },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: NotificationsService, useValue: {} },
      ],
    }).compile();
    service = module.get(ConversationsService);
  });

  it('los participantes acceden a su conversación', async () => {
    mockConversationRepo.findOne.mockResolvedValue(serviceConversation);

    await expect(
      service.assertCanAccess('conv-uuid', {
        uuid: 'client-uuid',
        role: UserRole.CLIENT,
      }),
    ).resolves.toBeUndefined();
    await expect(
      service.assertCanAccess('conv-uuid', {
        uuid: 'pro-uuid',
        role: UserRole.PROFESSIONAL,
      }),
    ).resolves.toBeUndefined();
  });

  it('un tercero no lee ni escribe en la conversación (responde "no encontrada")', async () => {
    // Regresión: conversation(uuid) y sendMessage no tenían guard ni chequeo de pertenencia.
    mockConversationRepo.findOne.mockResolvedValue(serviceConversation);

    await expect(
      service.assertCanAccess('conv-uuid', {
        uuid: 'otro',
        role: UserRole.CLIENT,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('un agente de soporte solo entra a chats de SOPORTE, y solo si se permite al staff', async () => {
    const agent = { uuid: 'agent-uuid', role: UserRole.SUPPORT };
    mockConversationRepo.findOne.mockResolvedValue({
      ...serviceConversation,
      type: ConversationType.SUPPORT,
    });
    await expect(
      service.assertCanAccess('conv-uuid', agent, true),
    ).resolves.toBeUndefined();
    await expect(service.assertCanAccess('conv-uuid', agent)).rejects.toThrow(
      NotFoundException,
    );

    mockConversationRepo.findOne.mockResolvedValue(serviceConversation);
    await expect(
      service.assertCanAccess('conv-uuid', agent, true),
    ).rejects.toThrow(NotFoundException);
  });

  it('no se puede responder una oferta de una conversación ajena', async () => {
    mockMessageRepo.findOne.mockResolvedValue({
      conversation: serviceConversation,
    });

    await expect(
      service.assertCanAccessMessage('msg-uuid', {
        uuid: 'otro',
        role: UserRole.CLIENT,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
