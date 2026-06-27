import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionsResolver } from '../resolvers/subscriptions.resolver';
import { SubscriptionsService } from '../services/subscriptions.service';
import { SubscriptionStatus } from '../../../utils/enums';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';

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
});
