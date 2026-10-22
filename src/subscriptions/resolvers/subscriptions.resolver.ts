import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';

import { Subscription } from '../entities/subscription.entity';
import { SubscriptionsService } from '../services/subscriptions.service';
import { SubscriptionsPaginated } from '../models/subscriptions';
import { StripeSessionResponse } from '../models/stripe-session.model';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { CheckoutSessionInput } from '../dto/checkout-session.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';
import { SuccessResponse } from '../../utils/models/success';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';

@Resolver(() => Subscription)
export class SubscriptionsResolver {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  // ─────────────────────────────────────────────────────────
  // Queries — Administración
  // ─────────────────────────────────────────────────────────

  @Query(() => SubscriptionsPaginated, { name: 'subscriptions' })
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  findAll(@Args() args: FetchSubscriptionsArgs) {
    return this.subscriptionsService.findAll(args);
  }

  @Query(() => Subscription, { name: 'subscription' })
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.subscriptionsService.findOne(uuid);
  }

  // ─────────────────────────────────────────────────────────
  // Queries — Profesional autenticado
  // ─────────────────────────────────────────────────────────

  /**
   * Retorna la suscripción activa del profesional autenticado.
   * El frontend puede usarla para mostrar el estado de la suscripción,
   * la fecha de expiración y el historial de facturas.
   */
  @Query(() => Subscription, { name: 'mySubscription' })
  @UseGuards(GqlAuthGuard)
  getMySubscription(@CurrentUser() user: ValidatedUser) {
    return this.subscriptionsService.getMySubscription(user.uuid);
  }

  // ─────────────────────────────────────────────────────────
  // Mutations — Administración
  // ─────────────────────────────────────────────────────────

  // Sin guard, cualquiera podía darse el plan Pro: solo ADMIN (Stripe usa el webhook).
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  createSubscription(@Args('input') input: CreateSubscriptionInput) {
    return this.subscriptionsService.create(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  updateSubscription(@Args('input') input: UpdateSubscriptionInput) {
    return this.subscriptionsService.update(input);
  }

  // ─────────────────────────────────────────────────────────
  // Mutations — Flujo Stripe (Profesional autenticado)
  // ─────────────────────────────────────────────────────────

  /**
   * Inicia el flujo de pago de Stripe Checkout.
   * Devuelve una URL a la que el frontend debe redirigir al profesional.
   *
   * Flujo:
   *   1. Se crea (o reutiliza) un Customer de Stripe para el usuario
   *   2. Se genera una sesión de Checkout de Stripe
   *   3. Se retorna la URL de la sesión
   *   4. Stripe notifica el resultado vía webhook → POST /stripe/webhook
   */
  @Mutation(() => StripeSessionResponse)
  @UseGuards(GqlAuthGuard)
  createCheckoutSession(
    @Args('input') input: CheckoutSessionInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    return this.subscriptionsService.initiateCheckout(
      user.uuid,
      input.priceId,
      frontendUrl,
    );
  }

  /**
   * Abre el portal de gestión de Stripe para el profesional autenticado.
   * Permite cancelar, cambiar de plan o actualizar el método de pago
   * directamente en la interfaz segura de Stripe.
   */
  @Mutation(() => StripeSessionResponse)
  @UseGuards(GqlAuthGuard)
  createCustomerPortal(@CurrentUser() user: ValidatedUser) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    return this.subscriptionsService.openCustomerPortal(user.uuid, frontendUrl);
  }
}
