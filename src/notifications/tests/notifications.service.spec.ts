import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));

import { NotificationsService } from '../services/notifications.service';
import { Notification } from '../entities/notification.entity';
import { User } from '../../users/entities/user.entity';
import { PushService } from '../push/push.service';
import { NotificationType, UserRole } from '../../utils/enums';
import { NotFoundException } from '@nestjs/common';

const mockNotificationRepo = {
  create: jest.fn((dto) => ({ ...dto, id: 1 })),
  save: jest.fn((n) => Promise.resolve({ ...n, uuid: n.uuid ?? 'notif-uuid' })),
  insert: jest.fn(() => Promise.resolve({ identifiers: [{ id: 1 }] })),
  query: jest.fn(),
  findOne: jest.fn(),
  findAndCount: jest.fn(),
  update: jest.fn(),
};

const mockUserRepo = {
  findOne: jest.fn(),
  query: jest.fn(),
};

const mockPushService = {
  sendToTokens: jest.fn(() => Promise.resolve()),
};

describe('NotificationsService.notifyUser (in-app + push)', () => {
  let service: NotificationsService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getRepositoryToken(Notification),
          useValue: mockNotificationRepo,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: PushService, useValue: mockPushService },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  it('guarda la notificación in-app y envía push cuando hay token', async () => {
    mockUserRepo.query.mockResolvedValue([
      { pushToken: 'ExponentPushToken[abc]', allow: null },
    ]);

    await service.notifyUser({
      userId: 7,
      type: NotificationType.BOOKING,
      title: 'Reserva aceptada ✅',
      description: 'desc',
      redirectUuid: 'booking-uuid',
    });

    expect(mockNotificationRepo.insert).toHaveBeenCalledTimes(1);
    const saved = mockNotificationRepo.create.mock.calls[0][0];
    expect(saved).toMatchObject({
      userId: 7,
      type: NotificationType.BOOKING,
      title: 'Reserva aceptada ✅',
      redirectUuid: 'booking-uuid',
    });
    expect(mockPushService.sendToTokens).toHaveBeenCalledWith(
      ['ExponentPushToken[abc]'],
      'Reserva aceptada ✅',
      'desc',
      { type: NotificationType.BOOKING, redirectUuid: 'booking-uuid' },
    );
  });

  it('guarda in-app pero NO envía push si el usuario no tiene token', async () => {
    mockUserRepo.query.mockResolvedValue([{ pushToken: null, allow: null }]);

    await service.notifyUser({
      userId: 7,
      type: NotificationType.MESSAGE,
      title: 't',
      description: 'd',
    });

    expect(mockNotificationRepo.insert).toHaveBeenCalledTimes(1);
    expect(mockPushService.sendToTokens).not.toHaveBeenCalled();
  });

  it('NO notifica si la preferencia está apagada', async () => {
    mockUserRepo.query.mockResolvedValue([
      { pushToken: 'ExponentPushToken[abc]', allow: false },
    ]);

    await service.notifyUser({
      userId: 7,
      type: NotificationType.MESSAGE,
      title: 't',
      description: 'd',
      pref: 'allow_messages',
    });

    expect(mockNotificationRepo.insert).not.toHaveBeenCalled();
    expect(mockPushService.sendToTokens).not.toHaveBeenCalled();
  });

  it('notifica cuando NO existe fila de preferencias (default = permitido)', async () => {
    // LEFT JOIN sin fila de preferencias → `allow` llega NULL.
    mockUserRepo.query.mockResolvedValue([{ pushToken: null, allow: null }]);

    await service.notifyUser({
      userId: 7,
      type: NotificationType.REVIEW,
      title: 't',
      description: 'd',
      pref: 'allow_reviews',
    });

    expect(mockNotificationRepo.insert).toHaveBeenCalledTimes(1);
  });

  it('no notifica a un usuario inexistente', async () => {
    mockUserRepo.query.mockResolvedValue([]);

    await service.notifyUser({
      userId: 404,
      type: NotificationType.MESSAGE,
      title: 't',
      description: 'd',
    });

    expect(mockNotificationRepo.insert).not.toHaveBeenCalled();
  });
});

describe('NotificationsService.sendTestPush', () => {
  let service: NotificationsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getRepositoryToken(Notification),
          useValue: mockNotificationRepo,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: PushService, useValue: mockPushService },
      ],
    }).compile();
    service = module.get(NotificationsService);
  });

  it('devuelve no_token si el usuario no registró token push', async () => {
    mockUserRepo.findOne.mockResolvedValue({
      id: 1,
      uuid: 'u',
      expoPushToken: null,
    });
    const res = await service.sendTestPush('u');
    expect(res.status).toBe('no_token');
    expect(mockPushService.sendToTokens).not.toHaveBeenCalled();
  });

  it('envía la push de prueba cuando hay token', async () => {
    mockUserRepo.findOne.mockResolvedValue({
      id: 1,
      uuid: 'u',
      expoPushToken: 'ExponentPushToken[xyz]',
    });
    const res = await service.sendTestPush('u');
    expect(res.status).toBe('ok');
    expect(mockPushService.sendToTokens).toHaveBeenCalledTimes(1);
  });
});

describe('NotificationsService.markAsRead (dueño)', () => {
  let service: NotificationsService;
  const owner = { uuid: 'owner-uuid', role: UserRole.CLIENT };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getRepositoryToken(Notification),
          useValue: mockNotificationRepo,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: PushService, useValue: mockPushService },
      ],
    }).compile();
    service = module.get(NotificationsService);
    mockNotificationRepo.findOne.mockResolvedValue({
      id: 9,
      uuid: 'notif-uuid',
      user: { uuid: 'owner-uuid' },
    });
  });

  it('el dueño marca su notificación como leída', async () => {
    await service.markAsRead('notif-uuid', owner);

    expect(mockNotificationRepo.update).toHaveBeenCalledWith(
      { id: 9 },
      { isRead: true },
    );
  });

  it('otro usuario no puede marcar una notificación ajena (responde "no existe")', async () => {
    // Regresión: markNotificationAsRead no tenía guard ni chequeo de dueño.
    await expect(
      service.markAsRead('notif-uuid', { uuid: 'otro', role: UserRole.CLIENT }),
    ).rejects.toThrow(NotFoundException);
    expect(mockNotificationRepo.update).not.toHaveBeenCalled();
  });
});
