import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionsResolver } from '../resolvers/subscriptions.resolver';
import { SubscriptionsService } from '../services/subscriptions.service';
import { SubscriptionStatus } from '../../utils/enums';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { CheckoutSessionInput } from '../dto/checkout-session.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

describe('SubscriptionsResolver', () => {
  let resolver: SubscriptionsResolver;
  let service: SubscriptionsService;

  const mockSubscriptionsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    getMySubscription: jest.fn(),
    initiateCheckout: jest.fn(),
    openCustomerPortal: jest.fn(),
  };

  const mockUser: ValidatedUser = {
    uuid: 'user-uuid-123',
    email: 'professional@example.com',
    role: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsResolver,
        { provide: SubscriptionsService, useValue: mockSubscriptionsService },
      ],
    }).compile();

    resolver = module.get<SubscriptionsResolver>(SubscriptionsResolver);
    service = module.get<SubscriptionsService>(SubscriptionsService);
  });

  describe('Query: subscriptions', () => {
    it('debe llamar a service.findAll con los argumentos indicados', async () => {
      const args: FetchSubscriptionsArgs = {
        page: 1,
        take: 5,
        status: SubscriptionStatus.ACTIVE,
      };
      const expectedResponse = {
        data: [],
        total: 0,
        currentPage: 1,
        prevPage: null,
        nextPage: null,
        lastPage: 0,
      };
      mockSubscriptionsService.findAll.mockResolvedValue(expectedResponse);

      const result = await resolver.findAll(args);

      expect(service.findAll).toHaveBeenCalledWith(args);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Query: subscription', () => {
    it('debe llamar a service.findOne con el uuid indicado', async () => {
      const sub = { uuid: 'sub-123', id: 1 };
      mockSubscriptionsService.findOne.mockResolvedValue(sub);

      const result = await resolver.findOne('sub-123');

      expect(service.findOne).toHaveBeenCalledWith('sub-123');
      expect(result).toEqual(sub);
    });
  });

  describe('Query: mySubscription', () => {
    it('debe obtener la suscripción activa del usuario logueado', async () => {
      const sub = { uuid: 'sub-active', id: 1, stripeCustomerId: 'cus_123' };
      mockSubscriptionsService.getMySubscription.mockResolvedValue(sub);

      const result = await resolver.getMySubscription(mockUser);

      expect(service.getMySubscription).toHaveBeenCalledWith(mockUser.uuid);
      expect(result).toEqual(sub);
    });
  });

  describe('Mutation: createSubscription', () => {
    it('debe llamar a service.create con el input indicado', async () => {
      const input: CreateSubscriptionInput = {
        userUuid: 'user-uuid',
        stripeCustomerId: 'cus_123',
        stripeSubscriptionId: 'sub_123',
        stripePriceId: 'price_123',
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(),
      };
      const expectedResponse = { status: 'ok', uuid: 'sub-123' };
      mockSubscriptionsService.create.mockResolvedValue(expectedResponse);

      const result = await resolver.createSubscription(input);

      expect(service.create).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: updateSubscription', () => {
    it('debe llamar a service.update con el input indicado (cancelación/modificación)', async () => {
      const input: UpdateSubscriptionInput = {
        uuid: 'sub-123',
        status: SubscriptionStatus.CANCELED,
        canceledAt: new Date(),
      };
      const expectedResponse = { status: 'ok', uuid: 'sub-123' };
      mockSubscriptionsService.update.mockResolvedValue(expectedResponse);

      const result = await resolver.updateSubscription(input);

      expect(service.update).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: createCheckoutSession', () => {
    it('debe llamar a service.initiateCheckout con el precio e iniciar sesion de pago', async () => {
      const input: CheckoutSessionInput = {
        priceId: 'price_premium_123',
      };
      const expectedResponse = { url: 'https://checkout.stripe.com/pay/session_123' };
      mockSubscriptionsService.initiateCheckout.mockResolvedValue(expectedResponse);

      const result = await resolver.createCheckoutSession(input, mockUser);

      expect(service.initiateCheckout).toHaveBeenCalledWith(
        mockUser.uuid,
        input.priceId,
        expect.any(String),
      );
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: createCustomerPortal', () => {
    it('debe llamar a service.openCustomerPortal y retornar URL de gestion', async () => {
      const expectedResponse = { url: 'https://billing.stripe.com/session_abc' };
      mockSubscriptionsService.openCustomerPortal.mockResolvedValue(expectedResponse);

      const result = await resolver.createCustomerPortal(mockUser);

      expect(service.openCustomerPortal).toHaveBeenCalledWith(
        mockUser.uuid,
        expect.any(String),
      );
      expect(result).toEqual(expectedResponse);
    });
  });
});
