import { Test, TestingModule } from '@nestjs/testing';
import { StripeService } from '../services/stripe.service';
import config from '../../config';
import Stripe from 'stripe';

jest.mock('stripe', () => {
  const mockStripeInstance = {
    customers: {
      create: jest.fn().mockResolvedValue({ id: 'cus_mocked_123' }),
    },
    checkout: {
      sessions: {
        create: jest.fn().mockResolvedValue({ id: 'cs_mocked_123', url: 'https://checkout.stripe.com/pay/cs_mocked_123' }),
      },
    },
    billingPortal: {
      sessions: {
        create: jest.fn().mockResolvedValue({ id: 'bps_mocked_123', url: 'https://billing.stripe.com/bps_mocked_123' }),
      },
    },
    subscriptions: {
      update: jest.fn().mockResolvedValue({ id: 'sub_mocked_123', cancel_at_period_end: true }),
    },
    webhooks: {
      constructEvent: jest.fn().mockReturnValue({ id: 'evt_mocked_123', type: 'customer.subscription.created' }),
    },
  };

  const mockConstructor = jest.fn().mockImplementation(() => mockStripeInstance);

  return mockConstructor;
});

describe('StripeService', () => {
  let service: StripeService;
  let stripeInstance: any;

  const mockConfig = {
    stripe: {
      apiKey: 'sk_test_mockApiKey',
      webhookSecret: 'whsec_mockWebhookSecret',
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StripeService,
        {
          provide: config.KEY,
          useValue: mockConfig,
        },
      ],
    }).compile();

    service = module.get<StripeService>(StripeService);
    stripeInstance = (service as any).stripe;
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('createCustomer', () => {
    it('debe llamar a stripe.customers.create con el email y name correctos', async () => {
      const email = 'test@example.com';
      const name = 'Test User';

      const customer = await service.createCustomer(email, name);

      expect(stripeInstance.customers.create).toHaveBeenCalledWith({ email, name });
      expect(customer).toEqual({ id: 'cus_mocked_123' });
    });
  });

  describe('createCheckoutSession', () => {
    it('debe llamar a stripe.checkout.sessions.create con los parametros correctos', async () => {
      const customerId = 'cus_mocked_123';
      const priceId = 'price_mocked_123';
      const successUrl = 'http://localhost:3001/success';
      const cancelUrl = 'http://localhost:3001/cancel';

      const session = await service.createCheckoutSession(customerId, priceId, successUrl, cancelUrl);

      expect(stripeInstance.checkout.sessions.create).toHaveBeenCalledWith({
        customer: customerId,
        payment_method_types: ['card'],
        line_items: [{ price: priceId, quantity: 1 }],
        mode: 'subscription',
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
      expect(session).toEqual({
        id: 'cs_mocked_123',
        url: 'https://checkout.stripe.com/pay/cs_mocked_123',
      });
    });
  });

  describe('createCustomerPortal', () => {
    it('debe llamar a stripe.billingPortal.sessions.create con los parametros correctos', async () => {
      const customerId = 'cus_mocked_123';
      const returnUrl = 'http://localhost:3001/return';

      const session = await service.createCustomerPortal(customerId, returnUrl);

      expect(stripeInstance.billingPortal.sessions.create).toHaveBeenCalledWith({
        customer: customerId,
        return_url: returnUrl,
      });
      expect(session).toEqual({
        id: 'bps_mocked_123',
        url: 'https://billing.stripe.com/bps_mocked_123',
      });
    });
  });

  describe('cancelSubscription', () => {
    it('debe llamar a stripe.subscriptions.update con cancel_at_period_end en true', async () => {
      const subscriptionId = 'sub_mocked_123';

      const subscription = await service.cancelSubscription(subscriptionId);

      expect(stripeInstance.subscriptions.update).toHaveBeenCalledWith(subscriptionId, {
        cancel_at_period_end: true,
      });
      expect(subscription).toEqual({
        id: 'sub_mocked_123',
        cancel_at_period_end: true,
      });
    });
  });

  describe('constructWebhookEvent', () => {
    it('debe llamar a stripe.webhooks.constructEvent con los argumentos correctos', () => {
      const rawBody = Buffer.from('raw_body_test');
      const signature = 't=123,v1=abc';
      const secret = 'whsec_mockWebhookSecret';

      const event = service.constructWebhookEvent(rawBody, signature, secret);

      expect(stripeInstance.webhooks.constructEvent).toHaveBeenCalledWith(rawBody, signature, secret);
      expect(event).toEqual({
        id: 'evt_mocked_123',
        type: 'customer.subscription.created',
      });
    });
  });
});
