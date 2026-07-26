import { Test, TestingModule } from '@nestjs/testing';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid',
}));

import { VerificationListener } from '../listeners/verification.listener';
import { NotificationsService } from '../services/notifications.service';
import { NotificationType } from '../../utils/enums';

const mockNotificationsService = {
  notifyUser: jest.fn().mockResolvedValue(undefined),
};

describe('VerificationListener', () => {
  let listener: VerificationListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationListener,
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();
    listener = module.get(VerificationListener);
  });

  it('verificación aprobada → notifica con la insignia (SYSTEM)', async () => {
    await listener.handleResolved({ userId: 7, approved: true });

    expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7,
        type: NotificationType.SYSTEM,
        title: expect.stringContaining('verificada'),
      }),
    );
  });

  it('verificación rechazada → notifica con la guía para reintentar', async () => {
    await listener.handleResolved({ userId: 7, approved: false });

    expect(mockNotificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7,
        title: expect.stringContaining('rechazada'),
        description: expect.stringContaining('Verificación'),
      }),
    );
  });

  it('payload sin userId → no notifica', async () => {
    await listener.handleResolved({ userId: 0 as never, approved: true });
    expect(mockNotificationsService.notifyUser).not.toHaveBeenCalled();
  });
});
