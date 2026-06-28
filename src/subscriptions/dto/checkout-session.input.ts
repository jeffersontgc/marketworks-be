import { InputType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

@InputType()
export class CheckoutSessionInput {
  @ApiProperty({
    description: 'ID del precio de Stripe al que el profesional se suscribirá (ej: price_xxx)',
    example: 'price_1OqXXXXXXXXXXXXXX',
  })
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  priceId: string;
}
