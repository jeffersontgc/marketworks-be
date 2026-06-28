import {
  Controller,
  Post,
  Req,
  Headers,
  BadRequestException,
  Logger,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Request } from 'express';
import Stripe = require('stripe');

import { SubscriptionsService } from '../services/subscriptions.service';
import { StripeService } from '../services/stripe.service';

/**
 * StripeWebhookController
 *
 * Endpoint exclusivo para recibir eventos de Stripe vía webhook.
 *
 * IMPORTANTE:
 * - No aplica JwtAuthGuard porque Stripe firma las peticiones con su propio
 *   mecanismo (cabecera `stripe-signature` + secreto del webhook).
 * - Requiere el rawBody de Express para verificar la firma. El bootstrap de
 *   NestJS ya arranca con `rawBody: true` en main.ts.
 * - Siempre debe responder 200 rápidamente; Stripe reintenta si no hay respuesta.
 *
 * Eventos manejados:
 *   - customer.subscription.created  → sincronizar sub en BD
 *   - customer.subscription.updated  → actualizar status, periodos y cancelAtPeriodEnd
 *   - customer.subscription.deleted  → marcar como canceled
 *   - invoice.payment_succeeded      → registrar factura en BD
 *   - invoice.payment_failed         → marcar sub como past_due
 */
@ApiTags('Stripe Webhook')
@Controller('stripe')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);

  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly stripeService: StripeService,
  ) {}

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook de Stripe',
    description:
      'Recibe y procesa eventos de Stripe. Verificación de firma incluida.',
  })
  @ApiResponse({ status: 200, description: 'Evento recibido correctamente.' })
  @ApiResponse({
    status: 400,
    description: 'Firma inválida o payload malformado.',
  })
  async handleWebhook(
    @Req() request: Request,
    @Headers('stripe-signature') signature: string,
  ) {
    if (!signature) {
      throw new BadRequestException(
        'Cabecera stripe-signature ausente en la petición.',
      );
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? '';
    const rawBody = (request as any).rawBody as Buffer;

    if (!rawBody) {
      throw new BadRequestException(
        'rawBody no disponible. Asegúrate de que el servidor arranca con rawBody: true.',
      );
    }

    let event: Stripe.Event;

    try {
      event = this.stripeService.constructWebhookEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (err) {
      this.logger.error(`Firma inválida del webhook de Stripe: ${err.message}`);
      throw new BadRequestException(
        `Firma de webhook inválida: ${err.message}`,
      );
    }

    // Procesar el evento de forma asíncrona sin bloquear la respuesta
    await this.subscriptionsService.handleWebhookEvent(event);

    return { received: true };
  }
}
