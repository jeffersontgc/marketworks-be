import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import Stripe = require('stripe');
import config from '../../config';

/**
 * StripeService — Wrapper del SDK oficial de Stripe.
 *
 * Toda la comunicación con la API de Stripe pasa por este servicio,
 * lo que permite mockearlo fácilmente en tests y centralizar la lógica
 * de reintentos, logging y manejo de errores de la API externa.
 */
@Injectable()
export class StripeService {
  private readonly stripe: Stripe;
  private readonly logger = new Logger(StripeService.name);

  constructor(
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,
  ) {
    const apiKey = this.configService.stripe.apiKey || 'sk_test_placeholder';
    this.stripe = new Stripe(apiKey, {
      apiVersion: '2026-06-24.dahlia',
    });
    if (!this.configService.stripe.apiKey) {
      this.logger.warn(
        'STRIPE_API_KEY no está configurada. StripeService se inicializó con un placeholder (modo desarrollo).',
      );
    }
  }

  /**
   * Crea un Customer en Stripe para asociarlo al usuario profesional.
   * Debe llamarse una sola vez al iniciar el primer checkout.
   */
  async createCustomer(email: string, name: string): Promise<Stripe.Customer> {
    this.logger.log(`Creando Customer en Stripe para: ${email}`);
    return this.stripe.customers.create({ email, name });
  }

  /**
   * Crea una sesión de Stripe Checkout para suscripción recurrente.
   * Devuelve la URL a la que debe redirigirse al usuario.
   *
   * @param customerId  - ID del Customer de Stripe (cus_xxx)
   * @param priceId     - ID del precio de Stripe (price_xxx)
   * @param successUrl  - URL del frontend a redirigir si el pago es exitoso
   * @param cancelUrl   - URL del frontend a redirigir si el usuario cancela
   */
  async createCheckoutSession(
    customerId: string,
    priceId: string,
    successUrl: string,
    cancelUrl: string,
  ): Promise<Stripe.Checkout.Session> {
    this.logger.log(`Creando Checkout Session para customer: ${customerId}`);
    return this.stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
  }

  /**
   * Crea una sesión del Customer Portal de Stripe.
   * Permite al profesional gestionar o cancelar su suscripción sin código adicional.
   *
   * @param customerId - ID del Customer de Stripe (cus_xxx)
   * @param returnUrl  - URL del frontend a redirigir al cerrar el portal
   */
  async createCustomerPortal(
    customerId: string,
    returnUrl: string,
  ): Promise<Stripe.BillingPortal.Session> {
    this.logger.log(`Creando Customer Portal para customer: ${customerId}`);
    return this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
  }

  /**
   * Cancela una suscripción de Stripe al final del periodo vigente
   * (sin cobrar inmediatamente al cliente).
   *
   * @param stripeSubscriptionId - ID de la suscripción de Stripe (sub_xxx)
   */
  async cancelSubscription(
    stripeSubscriptionId: string,
  ): Promise<Stripe.Subscription> {
    this.logger.log(`Cancelando suscripción al final del periodo: ${stripeSubscriptionId}`);
    return this.stripe.subscriptions.update(stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
  }

  /**
   * Verifica la firma del webhook de Stripe y construye el objeto Event.
   * Lanza un error si la firma es inválida o el payload está malformado.
   *
   * @param rawBody   - Body crudo del request (Buffer), NO el body parseado
   * @param signature - Cabecera `stripe-signature` del request
   * @param secret    - Secreto del webhook configurado en el dashboard de Stripe
   */
  constructWebhookEvent(
    rawBody: Buffer,
    signature: string,
    secret: string,
  ): Stripe.Event {
    return this.stripe.webhooks.constructEvent(rawBody, signature, secret);
  }
}
