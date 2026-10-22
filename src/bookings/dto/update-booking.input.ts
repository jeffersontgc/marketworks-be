import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsDate,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { BookingCancellationReason, BookingStatus } from '../../utils/enums';

export const MAX_CANCELLATION_NOTE_LENGTH = 500;

@InputType()
export class UpdateBookingInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  @Field(() => BookingStatus, { nullable: true })
  status?: BookingStatus;

  /**
   * @deprecated Se ignora: quien realiza el cambio sale del token. Se mantiene
   * en el schema para no romper a los clientes que todavía lo envían.
   */
  @IsOptional()
  @IsUUID()
  @Field(() => String, {
    nullable: true,
    deprecationReason: 'El actor se toma del token de sesión.',
  })
  actorUuid?: string;

  /** Motivo al cancelar (lo ve la contraparte). */
  @IsOptional()
  @IsEnum(BookingCancellationReason)
  @Field(() => BookingCancellationReason, { nullable: true })
  cancellationReason?: BookingCancellationReason;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_CANCELLATION_NOTE_LENGTH)
  @Field(() => String, { nullable: true })
  cancellationNote?: string;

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
