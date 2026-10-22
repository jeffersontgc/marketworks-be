import { InputType, Field, Int } from '@nestjs/graphql';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_REVIEW_COMMENT_LENGTH = 1000;

@InputType()
export class CreateReviewInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  bookingUuid: string;

  /** @deprecated Se ignora: el cliente sale del token y debe ser el de la reserva. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, {
    nullable: true,
    deprecationReason: 'El cliente se toma del token de sesión.',
  })
  clientUuid?: string;

  /** @deprecated Se ignora: el profesional sale de la reserva. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, {
    nullable: true,
    deprecationReason: 'El profesional se toma de la reserva.',
  })
  professionalUuid?: string;

  @Min(1)
  @Max(5)
  @Field(() => Int)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_REVIEW_COMMENT_LENGTH)
  @Field(() => String, { nullable: true })
  comment?: string;
}
