import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsDate,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { BookingStatus } from '../../utils/enums';

@InputType()
export class UpdateBookingInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  @Field(() => BookingStatus, { nullable: true })
  status?: BookingStatus;

  /** Quién realiza el cambio (para notificar a la contraparte, ej. cancelación). */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  actorUuid?: string;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  scheduledDate?: Date;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  address?: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  totalPrice?: number;
}
