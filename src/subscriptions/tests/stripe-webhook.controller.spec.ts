import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';
import { StripeWebhookController } from '../controllers/stripe-webhook.controller';
import { SubscriptionsService } from '../services/subscriptions.service';
import { StripeService } from '../services/stripe.service';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

describe('StripeWebhookController', () => {
  let controller: StripeWebhookController;
  let subscriptionsService: SubscriptionsService;
  let stripeService: StripeService;

  const mockSubscriptionsService = {
    handleWebhookEvent: jest.fn().mockResolvedValue(undefined),
  };

  const mockStripeService = {
    constructWebhookEvent: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [StripeWebhookController],
      providers: [
        { provide: SubscriptionsService, useValue: mockSubscriptionsService },
        { provide: StripeService, useValue: mockStripeService },
      ],
    }).compile();

    controller = module.get<StripeWebhookController>(StripeWebhookController);
    subscriptionsService = module.get<SubscriptionsService>(SubscriptionsService);
    stripeService = module.get<StripeService>(StripeService);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('handleWebhook', () => {
    it('debe lanzar BadRequestException si la firma de Stripe no está presente', async () => {
      const mockRequest = {} as Request;

      await expect(controller.handleWebhook(mockRequest, '')).rejects.toThrow(
        new BadRequestException('Cabecera stripe-signature ausente en la petición.'),
      );
    });

    it('debe lanzar BadRequestException si rawBody no está disponible', async () => {
      const mockRequest = {} as Request; // Sin rawBody

      await expect(controller.handleWebhook(mockRequest, 'sig_123')).rejects.toThrow(
        new BadRequestException('rawBody no disponible. Asegúrate de que el servidor arranca con rawBody: true.'),
      );
    });

    it('debe lanzar BadRequestException si la firma de webhook es inválida', async () => {
      const mockRequest = { rawBody: Buffer.from('payload') } as unknown as Request;
      mockStripeService.constructWebhookEvent.mockImplementation(() => {
        throw new Error('Firma invalida');
      });

      await expect(controller.handleWebhook(mockRequest, 'invalid_sig')).rejects.toThrow(
        new BadRequestException('Firma de webhook inválida: Firma invalida'),
      );
    });

    it('debe procesar el evento correctamente si la firma es válida', async () => {
      const mockRequest = { rawBody: Buffer.from('payload') } as any;
      const mockEvent = { id: 'evt_123', type: 'customer.subscription.created' };
      mockStripeService.constructWebhookEvent.mockReturnValue(mockEvent);

      const result = await controller.handleWebhook(mockRequest, 'valid_sig');

      expect(stripeService.constructWebhookEvent).toHaveBeenCalledWith(
        mockRequest.rawBody,
        'valid_sig',
        process.env.STRIPE_WEBHOOK_SECRET ?? '',
      );
      expect(subscriptionsService.handleWebhookEvent).toHaveBeenCalledWith(mockEvent);
      expect(result).toEqual({ received: true });
    });
  });
});
