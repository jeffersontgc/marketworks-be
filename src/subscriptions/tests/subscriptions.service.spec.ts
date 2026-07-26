import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

import { SubscriptionsService } from '../services/subscriptions.service';
import { StripeService } from '../services/stripe.service';
import { Subscription } from '../entities/subscription.entity';
import { SubscriptionInvoice } from '../entities/subscription-invoice.entity';
import { User } from '../../users/entities/user.entity';
import { SubscriptionStatus } from '../../utils/enums';
import config from '../../config';

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let eventEmitter: EventEmitter2;
  let stripeService: StripeService;

  const mockSubRepo = {
    findAndCount: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((sub) => Promise.resolve(sub)),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const mockInvoiceRepo = {
    findOne: jest.fn(),
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-invoice-uuid' })),
    save: jest.fn((inv) => Promise.resolve(inv)),
  };

  const mockUserRepo = {
    findOne: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const mockStripeService = {
    createCustomer: jest.fn(),
    createCheckoutSession: jest.fn(),
    createCustomerPortal: jest.fn(),
    cancelSubscription: jest.fn(),
    constructWebhookEvent: jest.fn(),
  };

  const mockConfig = {
    stripe: {
      apiKey: 'sk_test_key',
      webhookSecret: 'whsec_secret',
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: getRepositoryToken(Subscription), useValue: mockSubRepo },
        { provide: getRepositoryToken(SubscriptionInvoice), useValue: mockInvoiceRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: StripeService, useValue: mockStripeService },
        { provide: config.KEY, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
    stripeService = module.get<StripeService>(StripeService);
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

  // ── Tests del flujo Stripe Profesional ──────────────────────────────────────────

  describe('getMySubscription', () => {
    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.getMySubscription('user-uuid')).rejects.toThrow(
        new NotFoundException('Usuario user-uuid no encontrado'),
      );
    });

    it('debe lanzar NotFoundException si el usuario no tiene suscripción', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 1, uuid: 'user-uuid' });
      mockSubRepo.findOne.mockResolvedValue(null);

      await expect(service.getMySubscription('user-uuid')).rejects.toThrow(
        new NotFoundException('No tienes una suscripción activa. Usa createCheckoutSession para iniciar una.'),
      );
    });

    it('debe retornar la suscripción si existe', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 1, uuid: 'user-uuid' });
      const mockSub = { id: 10, uuid: 'sub-123', stripeCustomerId: 'cus_123' };
      mockSubRepo.findOne.mockResolvedValue(mockSub);

      const result = await service.getMySubscription('user-uuid');

      expect(result).toBe(mockSub);
      expect(mockSubRepo.findOne).toHaveBeenCalledWith({
        where: { user: { id: 1 } },
        relations: { invoices: true },
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('initiateCheckout', () => {
    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(service.initiateCheckout('ghost', 'price_123', 'http://url')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('debe crear un Customer nuevo en Stripe si no tiene suscripción previa', async () => {
      const mockUser = { id: 5, uuid: 'user-123', email: 'pro@test.com', firstname: 'Juan', lastname: 'Perez' };
      mockUserRepo.findOne.mockResolvedValue(mockUser);
      mockSubRepo.findOne.mockResolvedValue(null); // Sin sub previa
      mockStripeService.createCustomer.mockResolvedValue({ id: 'cus_stripe_new' });
      mockStripeService.createCheckoutSession.mockResolvedValue({ url: 'https://checkout.url' });

      const result = await service.initiateCheckout('user-123', 'price_abc', 'http://localhost:3001');

      expect(mockStripeService.createCustomer).toHaveBeenCalledWith('pro@test.com', 'Juan Perez');
      expect(mockSubRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          stripeCustomerId: 'cus_stripe_new',
          stripePriceId: 'price_abc',
          status: SubscriptionStatus.INCOMPLETE,
        }),
      );
      expect(mockStripeService.createCheckoutSession).toHaveBeenCalledWith(
        'cus_stripe_new',
        'price_abc',
        expect.any(String),
        expect.any(String),
      );
      expect(result).toEqual({ url: 'https://checkout.url' });
    });

    it('debe reutilizar el stripeCustomerId existente en la BD', async () => {
      const mockUser = { id: 5, uuid: 'user-123', email: 'pro@test.com' };
      const mockSub = { id: 10, stripeCustomerId: 'cus_reused_123' };
      mockUserRepo.findOne.mockResolvedValue(mockUser);
      mockSubRepo.findOne.mockResolvedValue(mockSub); // Ya tiene sub registrada
      mockStripeService.createCheckoutSession.mockResolvedValue({ url: 'https://checkout.url' });

      const result = await service.initiateCheckout('user-123', 'price_abc', 'http://localhost:3001');

      expect(mockStripeService.createCustomer).not.toHaveBeenCalled();
      expect(mockStripeService.createCheckoutSession).toHaveBeenCalledWith(
        'cus_reused_123',
        'price_abc',
        expect.any(String),
        expect.any(String),
      );
      expect(result).toEqual({ url: 'https://checkout.url' });
    });

    it('debe lanzar BadRequestException si Stripe no devuelve una URL', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 1, uuid: 'user-123' });
      mockSubRepo.findOne.mockResolvedValue({ stripeCustomerId: 'cus_123' });
      mockStripeService.createCheckoutSession.mockResolvedValue({ url: null }); // Falla URL

      await expect(service.initiateCheckout('user-123', 'price_123', 'http://url')).rejects.toThrow(
        new BadRequestException('No se pudo generar la URL de pago de Stripe.'),
      );
    });
  });

  describe('openCustomerPortal', () => {
    it('debe lanzar NotFoundException si el usuario no tiene suscripción pre-registrada', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 1, uuid: 'user-123' });
      mockSubRepo.findOne.mockResolvedValue(null);

      await expect(service.openCustomerPortal('user-123', 'http://url')).rejects.toThrow(
        new NotFoundException('No tienes una suscripción registrada. Usa createCheckoutSession primero.'),
      );
    });

    it('debe abrir la sesión del portal con el customerId correspondiente', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 1, uuid: 'user-123' });
      mockSubRepo.findOne.mockResolvedValue({ stripeCustomerId: 'cus_123' });
      mockStripeService.createCustomerPortal.mockResolvedValue({ url: 'https://portal.stripe.com/123' });

      const result = await service.openCustomerPortal('user-123', 'http://localhost:3001');

      expect(mockStripeService.createCustomerPortal).toHaveBeenCalledWith('cus_123', 'http://localhost:3001/professional/subscription');
      expect(result).toEqual({ url: 'https://portal.stripe.com/123' });
    });
  });

  // ── Tests de procesamiento del Webhook ──────────────────────────────────────────

  describe('handleWebhookEvent', () => {
    it('customer.subscription.created: debe actualizar la suscripción a active y lanzar evento', async () => {
      const existingSub = { id: 10, uuid: 'sub-uuid-123', stripeCustomerId: 'cus_123', user: { uuid: 'user-uuid' } };
      mockSubRepo.findOne.mockResolvedValue(existingSub); // Para findByStripeCustomerId

      const stripeSub = {
        id: 'sub_stripe_123',
        customer: 'cus_123',
        status: 'active',
        current_period_start: 1700000000,
        current_period_end: 1703000000,
        cancel_at_period_end: false,
        items: { data: [{ price: { id: 'price_premium' } }] },
      };

      await service.handleWebhookEvent({
        type: 'customer.subscription.created',
        id: 'evt_1',
        data: { object: stripeSub },
      } as any);

      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        {
          stripeSubscriptionId: 'sub_stripe_123',
          stripePriceId: 'price_premium',
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: new Date(1700000000 * 1000),
          currentPeriodEnd: new Date(1703000000 * 1000),
          cancelAtPeriodEnd: false,
        },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('subscription.activated', {
        uuid: 'sub-uuid-123',
        userUuid: 'user-uuid',
      });
    });

    it('customer.subscription.updated: debe sincronizar el status y periodos', async () => {
      const existingSub = { id: 10, uuid: 'sub-uuid-123', stripeSubscriptionId: 'sub_stripe_123' };
      mockSubRepo.findOne.mockResolvedValue(existingSub); // Para findByStripeId

      const stripeSub = {
        id: 'sub_stripe_123',
        customer: 'cus_123',
        status: 'past_due',
        current_period_start: 1700000000,
        current_period_end: 1703000000,
        cancel_at_period_end: true,
      };

      await service.handleWebhookEvent({
        type: 'customer.subscription.updated',
        id: 'evt_2',
        data: { object: stripeSub },
      } as any);

      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        {
          status: SubscriptionStatus.PAST_DUE,
          currentPeriodStart: new Date(1700000000 * 1000),
          currentPeriodEnd: new Date(1703000000 * 1000),
          cancelAtPeriodEnd: true,
        },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('subscription.updated', {
        uuid: 'sub-uuid-123',
        status: 'past_due',
      });
    });

    it('customer.subscription.deleted: debe marcar la sub como canceled', async () => {
      const existingSub = { id: 10, uuid: 'sub-uuid-123' };
      mockSubRepo.findOne.mockResolvedValue(existingSub);

      await service.handleWebhookEvent({
        type: 'customer.subscription.deleted',
        id: 'evt_3',
        data: { object: { id: 'sub_stripe_123' } },
      } as any);

      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        { status: SubscriptionStatus.CANCELED },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('subscription.canceled', {
        uuid: 'sub-uuid-123',
      });
    });

    it('invoice.payment_succeeded: debe registrar factura, pasar sub a active y omitir si ya existe', async () => {
      const existingSub = { id: 10, uuid: 'sub-uuid-123' };
      mockSubRepo.findOne.mockResolvedValue(existingSub);
      mockInvoiceRepo.findOne.mockResolvedValue(null); // No duplicado

      const stripeInvoice = {
        id: 'in_123',
        subscription: 'sub_stripe_123',
        amount_paid: 1500, // 15.00 USD
        currency: 'usd',
        invoice_pdf: 'http://pdf.url',
        status_transitions: { paid_at: 1700000000 },
      };

      await service.handleWebhookEvent({
        type: 'invoice.payment_succeeded',
        id: 'evt_4',
        data: { object: stripeInvoice },
      } as any);

      expect(mockInvoiceRepo.create).toHaveBeenCalledWith({
        uuid: 'mocked-uuid-12345',
        subscription: existingSub,
        stripeInvoiceId: 'in_123',
        amount: 15,
        currency: 'USD',
        invoicePdf: 'http://pdf.url',
        paidAt: new Date(1700000000 * 1000),
      });
      expect(mockInvoiceRepo.save).toHaveBeenCalled();
      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        { status: SubscriptionStatus.ACTIVE },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('subscription.invoice.paid', {
        subscriptionUuid: 'sub-uuid-123',
        amount: 15,
        currency: 'USD',
      });
    });

    it('invoice.payment_failed: debe marcar sub como past_due', async () => {
      const existingSub = { id: 10, uuid: 'sub-uuid-123', user: { uuid: 'user-uuid' } };
      mockSubRepo.findOne.mockResolvedValue(existingSub);

      const stripeInvoice = {
        id: 'in_failed_123',
        subscription: 'sub_stripe_123',
      };

      await service.handleWebhookEvent({
        type: 'invoice.payment_failed',
        id: 'evt_5',
        data: { object: stripeInvoice },
      } as any);

      expect(mockSubRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        { status: SubscriptionStatus.PAST_DUE },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('subscription.payment.failed', {
        uuid: 'sub-uuid-123',
        userUuid: 'user-uuid',
      });
    });
  });
});
