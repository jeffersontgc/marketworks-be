import { ObjectType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Respuesta para las mutaciones que generan una URL de redirección de Stripe:
 * - createCheckoutSession → URL de Stripe Checkout
 * - createCustomerPortal  → URL del portal de gestión de Stripe
 */
@ObjectType()
export class StripeSessionResponse {
  @ApiProperty({
    description: 'URL de redirección a Stripe (Checkout o Customer Portal)',
    example: 'https://checkout.stripe.com/pay/cs_test_xxx',
  })
  @Field(() => String)
  url: string;
}
