import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsDate,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

@InputType()
export class CreateBookingInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  clientUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  professionalUuid: string;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  serviceUuid?: string;

  @IsNotEmpty()
  @IsDate()
  @Field(() => Date)
  scheduledDate: Date;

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

  @IsNotEmpty()
  @IsNumber()
  @Field(() => Float)
  totalPrice: number;
}
