import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

import { SubscriptionsService } from '../services/subscriptions.service';
import { Subscription } from '../entities/subscription.entity';
import { SubscriptionInvoice } from '../entities/subscription-invoice.entity';
import { User } from '../../users/entities/user.entity';
import { SubscriptionStatus } from '../../../utils/enums';

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let eventEmitter: EventEmitter2;

  const mockSubRepo = {
    findAndCount: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((sub) => Promise.resolve(sub)),
    update: jest.fn(),
  };

  const mockInvoiceRepo = {};
  const mockUserRepo = {
    findOne: jest.fn(),
  };
  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: getRepositoryToken(Subscription), useValue: mockSubRepo },
        {
          provide: getRepositoryToken(SubscriptionInvoice),
          useValue: mockInvoiceRepo,
        },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  describe('findAll', () => {
    const defaultArgs = { page: 1, take: 10 };

    it('debe retornar listado paginado correctamente sin filtros', async () => {
      const subs = [{ id: 1, stripeCustomerId: 'cus_1' }];
      mockSubRepo.findAndCount.mockResolvedValue([subs, 1]);

      const result = await service.findAll(defaultArgs);

      expect(mockSubRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          skip: 0,
          take: 10,
          relations: { user: true, invoices: true },
        }),
      );
      expect(result).toEqual({
        data: subs,
        total: 1,
        currentPage: 1,
        prevPage: null,
        nextPage: null,
        lastPage: 1,
      });
    });

    it('debe filtrar por status cuando se provee', async () => {
      mockSubRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll({
        ...defaultArgs,
        status: SubscriptionStatus.ACTIVE,
      });

      expect(mockSubRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: SubscriptionStatus.ACTIVE },
        }),
      );
    });

    it('debe calcular prevPage y nextPage correctamente en múltiples páginas', async () => {
      mockSubRepo.findAndCount.mockResolvedValue([[], 35]);

      const resultPage2 = await service.findAll({ page: 2, take: 10 });

      expect(resultPage2).toEqual(
        expect.objectContaining({
          currentPage: 2,
          prevPage: 1,
          nextPage: 3,
          lastPage: 4,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('debe encontrar una suscripción por UUID', async () => {
      const sub = { uuid: 'sub-uuid', id: 1 };
      mockSubRepo.findOne.mockResolvedValue(sub);

      const result = await service.findOne('sub-uuid');

      expect(mockSubRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'sub-uuid' },
        relations: { user: true, invoices: true },
      });
      expect(result).toBe(sub);
    });

    it('debe lanzar NotFoundException si no existe', async () => {
      mockSubRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByStripeId', () => {
    it('debe encontrar una suscripción por su stripeSubscriptionId', async () => {
      const sub = { stripeSubscriptionId: 'sub_stripe_123', id: 1 };
      mockSubRepo.findOne.mockResolvedValue(sub);

      const result = await service.findByStripeId('sub_stripe_123');

      expect(mockSubRepo.findOne).toHaveBeenCalledWith({
        where: { stripeSubscriptionId: 'sub_stripe_123' },
        relations: { user: true },
      });
      expect(result).toBe(sub);
    });

    it('debe retornar null si no existe stripeSubscriptionId', async () => {
      mockSubRepo.findOne.mockResolvedValue(null);

      const result = await service.findByStripeId('unknown');

      expect(result).toBeNull();
    });
  });

  describe('create (Stripe Subscribe flow)', () => {
    const createInput = {
      userUuid: 'user-uuid-xyz',
      stripeCustomerId: 'cus_xyz',
      stripeSubscriptionId: 'sub_xyz',
      stripePriceId: 'price_xyz',
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(),
    };

    it('debe crear una suscripción exitosamente y emitir el evento subscription.created', async () => {
      const mockUser = { id: 10, uuid: 'user-uuid-xyz' };
      mockUserRepo.findOne.mockResolvedValue(mockUser);

      const result = await service.create(createInput);

      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: createInput.userUuid },
      });
      expect(mockSubRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          stripeCustomerId: createInput.stripeCustomerId,
          stripeSubscriptionId: createInput.stripeSubscriptionId,
          stripePriceId: createInput.stripePriceId,
          status: createInput.status,
          user: mockUser,
        }),
      );
      expect(mockSubRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'subscription.created',
        {
          uuid: 'mocked-uuid-12345',
          status: createInput.status,
        },
      );
      expect(result).toEqual({ status: 'ok', uuid: 'mocked-uuid-12345' });
    });

    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.create(createInput)).rejects.toThrow(
        new NotFoundException(`Usuario ${createInput.userUuid} no existe`),
      );
      expect(mockSubRepo.save).not.toHaveBeenCalled();
      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('update (Stripe unsubscribe/cancel / update flow)', () => {
    const updateInput = {
      uuid: 'sub-uuid-abc',
      status: SubscriptionStatus.CANCELED,
    };

    it('debe actualizar la suscripción y emitir el evento subscription.updated', async () => {
      const existingSub = {
        id: 2,
        uuid: 'sub-uuid-abc',
        status: SubscriptionStatus.ACTIVE,
      };
      mockSubRepo.findOne.mockResolvedValue(existingSub);

      const result = await service.update(updateInput);

      expect(mockSubRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'sub-uuid-abc' },
        relations: { user: true, invoices: true },
      });
      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 2 },
        { status: SubscriptionStatus.CANCELED },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'subscription.updated',
        {
          uuid: 'sub-uuid-abc',
          status: SubscriptionStatus.CANCELED,
        },
      );
      expect(result).toEqual({ status: 'ok', uuid: 'sub-uuid-abc' });
    });

    it('debe lanzar NotFoundException si la suscripción no existe', async () => {
      mockSubRepo.findOne.mockResolvedValue(null);

      await expect(service.update(updateInput)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockSubRepo.update).not.toHaveBeenCalled();
      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });
  });
});
