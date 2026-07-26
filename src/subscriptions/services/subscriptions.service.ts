import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigType } from '@nestjs/config';
import Stripe = require('stripe');

import { Subscription } from '../entities/subscription.entity';
import { SubscriptionInvoice } from '../entities/subscription-invoice.entity';
import { User } from '../../users/entities/user.entity';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';
import { SuccessResponse } from '../../utils/models/success';
import { StripeService } from './stripe.service';
import { SubscriptionStatus } from '../../utils/enums';
import config from '../../config';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly stripeService: StripeService,
    @Inject(config.KEY)
    private readonly configService: ConfigType<typeof config>,
  ) {}

  // ─────────────────────────────────────────────────────────
  // CRUD básico (administración)
  // ─────────────────────────────────────────────────────────

  async findAll(args: FetchSubscriptionsArgs) {
    const { page, take, status } = args;
    const skip = (page - 1) * take;

    const where: any = {};
    if (status) {
      where.status = status;
    }

    const [data, total] = await this.subRepo.findAndCount({
      where,
      relations: { user: true, invoices: true },
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  async findOne(uuid: string): Promise<Subscription> {
    const subscription = await this.subRepo.findOne({
      where: { uuid },
      relations: { user: true, invoices: true },
    });
    if (!subscription)
      throw new NotFoundException(`Suscripción ${uuid} no encontrada`);
    return subscription;
  }

  async findByStripeId(
    stripeSubscriptionId: string,
  ): Promise<Subscription | null> {
    return this.subRepo.findOne({
      where: { stripeSubscriptionId },
      relations: { user: true },
    });
  }

  async findByStripeCustomerId(
    stripeCustomerId: string,
  ): Promise<Subscription | null> {
    return this.subRepo.findOne({
      where: { stripeCustomerId },
      relations: { user: true },
    });
  }

  async create(args: CreateSubscriptionInput): Promise<SuccessResponse> {
    const { userUuid, ...rest } = args;

    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    const subscription = this.subRepo.create({
      ...rest,
      uuid: uuidv4(),
      user,
    });

    const saved = await this.subRepo.save(subscription);
    this.eventEmitter.emit('subscription.created', {
      uuid: saved.uuid,
      status: saved.status,
    });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateSubscriptionInput): Promise<SuccessResponse> {
    const { uuid, ...rest } = args;
    const subscription = await this.findOne(uuid);
    await this.subRepo.update({ id: subscription.id }, rest);
    this.eventEmitter.emit('subscription.updated', {
      uuid,
      status: rest.status,
    });
    return { status: 'ok', uuid };
  }

  // ─────────────────────────────────────────────────────────
  // Flujo Stripe — Profesional
  // ─────────────────────────────────────────────────────────

  /**
   * Retorna la suscripción activa del usuario autenticado.
   * Usada por la query `mySubscription` del resolver.
   */
  async getMySubscription(userUuid: string): Promise<Subscription> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no encontrado`);

    const subscription = await this.subRepo.findOne({
      where: { user: { id: user.id } },
      relations: { invoices: true },
      order: { createdAt: 'DESC' },
    });

    if (!subscription)
      throw new NotFoundException(
        'No tienes una suscripción activa. Usa createCheckoutSession para iniciar una.',
      );

    return subscription;
  }

  /**
   * Inicia el flujo de pago de Stripe Checkout.
   *
   * - Si el usuario ya tiene un `stripeCustomerId` registrado en BD, lo reutiliza.
   * - Si es la primera vez, crea un Customer en Stripe y lo persiste con status `incomplete`.
   * - Genera la sesión de Checkout y devuelve su URL.
   */
  async initiateCheckout(
    userUuid: string,
    priceId: string,
    frontendUrl: string,
  ): Promise<{ url: string }> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no encontrado`);

    // Buscar suscripción existente para reutilizar el Customer de Stripe
    let existingSubscription = await this.subRepo.findOne({
      where: { user: { id: user.id } },
    });

    let stripeCustomerId: string;

    if (existingSubscription) {
      // Reutilizar el Customer ya creado en Stripe
      stripeCustomerId = existingSubscription.stripeCustomerId;
    } else {
      // Primera vez: crear Customer en Stripe y pre-registrar en BD
      const fullName = `${user.firstname} ${user.lastname}`.trim();
      const customer = await this.stripeService.createCustomer(
        user.email,
        fullName,
      );
      stripeCustomerId = customer.id;

      const newSub = this.subRepo.create({
        uuid: uuidv4(),
        user,
        stripeCustomerId,
        stripePriceId: priceId,
        status: SubscriptionStatus.INCOMPLETE,
        cancelAtPeriodEnd: false,
      });
      existingSubscription = await this.subRepo.save(newSub);
    }

    const successUrl = `${frontendUrl}/professional/subscription/success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${frontendUrl}/professional/subscription/cancel`;

    const session = await this.stripeService.createCheckoutSession(
      stripeCustomerId,
      priceId,
      successUrl,
      cancelUrl,
    );

    if (!session.url) {
      throw new BadRequestException(
        'No se pudo generar la URL de pago de Stripe.',
      );
    }

    return { url: session.url };
  }

  /**
   * Abre el portal de gestión de Stripe para el usuario autenticado.
   * El profesional puede cancelar, cambiar de plan o actualizar el método de pago.
   */
  async openCustomerPortal(
    userUuid: string,
    frontendUrl: string,
  ): Promise<{ url: string }> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no encontrado`);

    const subscription = await this.subRepo.findOne({
      where: { user: { id: user.id } },
    });

    if (!subscription) {
      throw new NotFoundException(
        'No tienes una suscripción registrada. Usa createCheckoutSession primero.',
      );
    }

    const returnUrl = `${frontendUrl}/professional/subscription`;

    const portalSession = await this.stripeService.createCustomerPortal(
      subscription.stripeCustomerId,
      returnUrl,
    );

    return { url: portalSession.url };
  }

  // ─────────────────────────────────────────────────────────
  // Webhook — sincronización de eventos de Stripe con la BD
  // ─────────────────────────────────────────────────────────

  /**
   * Punto de entrada para todos los eventos del webhook de Stripe.
   * Despacha según el tipo de evento al handler privado correspondiente.
   */
  async handleWebhookEvent(event: Stripe.Event): Promise<void> {
    this.logger.log(`Webhook recibido: ${event.type} [${event.id}]`);

    switch (event.type) {
      case 'customer.subscription.created':
        await this.onSubscriptionCreated(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'customer.subscription.updated':
        await this.onSubscriptionUpdated(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'customer.subscription.deleted':
        await this.onSubscriptionDeleted(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'invoice.payment_succeeded':
        await this.onInvoicePaymentSucceeded(
          event.data.object as Stripe.Invoice,
        );
        break;

      case 'invoice.payment_failed':
        await this.onInvoicePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      default:
        // Stripe envía muchos eventos; ignorar los que no son relevantes
        this.logger.debug(`Evento ignorado: ${event.type}`);
    }
  }

  // ── Handlers privados de eventos ────────────────────────

  private async onSubscriptionCreated(
    stripeSub: any,
  ): Promise<void> {
    const customerId =
      typeof stripeSub.customer === 'string'
        ? stripeSub.customer
        : stripeSub.customer.id;

    const existing = await this.findByStripeCustomerId(customerId);
    if (!existing) {
      this.logger.warn(
        `customer.subscription.created: no se encontró suscripción para customer ${customerId}`,
      );
      return;
    }

    const priceId =
      stripeSub.items.data[0]?.price?.id ?? existing.stripePriceId;

    await this.subRepo.update(
      { id: existing.id },
      {
        stripeSubscriptionId: stripeSub.id,
        stripePriceId: priceId,
        status: stripeSub.status as SubscriptionStatus,
        currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
        currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
        cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
      },
    );

    this.eventEmitter.emit('subscription.activated', {
      uuid: existing.uuid,
      userUuid: existing.user?.uuid,
    });

    this.logger.log(
      `Suscripción activada: ${existing.uuid} | Stripe: ${stripeSub.id}`,
    );
  }

  private async onSubscriptionUpdated(
    stripeSub: any,
  ): Promise<void> {
    const existing = await this.findByStripeId(stripeSub.id);
    if (!existing) {
      this.logger.warn(
        `customer.subscription.updated: suscripción ${stripeSub.id} no encontrada en BD`,
      );
      return;
    }

    await this.subRepo.update(
      { id: existing.id },
      {
        status: stripeSub.status as SubscriptionStatus,
        currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
        currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
        cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
      },
    );

    this.eventEmitter.emit('subscription.updated', {
      uuid: existing.uuid,
      status: stripeSub.status,
    });

    this.logger.log(
      `Suscripción actualizada: ${existing.uuid} → ${stripeSub.status}`,
    );
  }

  private async onSubscriptionDeleted(
    stripeSub: any,
  ): Promise<void> {
    const existing = await this.findByStripeId(stripeSub.id);
    if (!existing) {
      this.logger.warn(
        `customer.subscription.deleted: suscripción ${stripeSub.id} no encontrada en BD`,
      );
      return;
    }

    await this.subRepo.update(
      { id: existing.id },
      { status: SubscriptionStatus.CANCELED },
    );

    this.eventEmitter.emit('subscription.canceled', {
      uuid: existing.uuid,
      userId: existing.userId,
    });
    this.logger.log(`Suscripción cancelada en BD: ${existing.uuid}`);
  }

  private async onInvoicePaymentSucceeded(
    invoice: any,
  ): Promise<void> {
    const stripeSubId =
      typeof invoice.subscription === 'string'
        ? invoice.subscription
        : invoice.subscription?.id;

    if (!stripeSubId) return;

    const existing = await this.findByStripeId(stripeSubId);
    if (!existing) {
      this.logger.warn(
        `invoice.payment_succeeded: suscripción ${stripeSubId} no encontrada en BD`,
      );
      return;
    }

    // Evitar duplicados si el webhook llega más de una vez
    const alreadyExists = await this.invoiceRepo.findOne({
      where: { stripeInvoiceId: invoice.id },
    });
    if (alreadyExists) {
      this.logger.debug(`Invoice ya registrada: ${invoice.id}`);
      return;
    }

    const invoiceEntity = this.invoiceRepo.create({
      uuid: uuidv4(),
      subscription: existing,
      stripeInvoiceId: invoice.id,
      amount: (invoice.amount_paid ?? 0) / 100,
      currency: invoice.currency.toUpperCase(),
      invoicePdf: invoice.invoice_pdf ?? undefined,
      paidAt: invoice.status_transitions?.paid_at
        ? new Date(invoice.status_transitions.paid_at * 1000)
        : new Date(),
    });

    await this.invoiceRepo.save(invoiceEntity);

    // Actualizar status de la suscripción a 'active' tras pago exitoso
    await this.subRepo.update(
      { id: existing.id },
      { status: SubscriptionStatus.ACTIVE },
    );

    this.eventEmitter.emit('subscription.invoice.paid', {
      subscriptionUuid: existing.uuid,
      amount: invoiceEntity.amount,
      currency: invoiceEntity.currency,
    });

    this.logger.log(
      `Invoice registrada: ${invoice.id} | Sub: ${existing.uuid}`,
    );
  }

  private async onInvoicePaymentFailed(
    invoice: any,
  ): Promise<void> {
    const stripeSubId =
      typeof invoice.subscription === 'string'
        ? invoice.subscription
        : invoice.subscription?.id;

    if (!stripeSubId) return;

    const existing = await this.findByStripeId(stripeSubId);
    if (!existing) {
      this.logger.warn(
        `invoice.payment_failed: suscripción ${stripeSubId} no encontrada en BD`,
      );
      return;
    }

    await this.subRepo.update(
      { id: existing.id },
      { status: SubscriptionStatus.PAST_DUE },
    );

    this.eventEmitter.emit('subscription.payment.failed', {
      uuid: existing.uuid,
      userUuid: existing.user?.uuid,
      userId: existing.userId,
    });

    this.logger.warn(
      `Pago fallido para suscripción: ${existing.uuid} | Invoice: ${invoice.id}`,
    );
  }
}
