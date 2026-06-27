import { InputType, Field } from '@nestjs/graphql';
import {
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { SubscriptionStatus } from '../../../utils/enums';

@InputType()
export class CreateSubscriptionInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  userUuid: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  stripeCustomerId: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  stripeSubscriptionId: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  stripePriceId: string;

  @IsNotEmpty()
  @IsEnum(SubscriptionStatus)
  @Field(() => SubscriptionStatus)
  status: SubscriptionStatus;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  trialStart?: Date;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  trialEnd?: Date;

  @IsNotEmpty()
  @IsDate()
  @Field(() => Date)
  currentPeriodStart: Date;

  @IsNotEmpty()
  @IsDate()
  @Field(() => Date)
  currentPeriodEnd: Date;
}
