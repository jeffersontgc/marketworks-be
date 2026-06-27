import { InputType, Field } from '@nestjs/graphql';
import { IsDate, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { SubscriptionStatus } from '../../../utils/enums';

@InputType()
export class UpdateSubscriptionInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  @Field(() => SubscriptionStatus, { nullable: true })
  status?: SubscriptionStatus;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  currentPeriodStart?: Date;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  currentPeriodEnd?: Date;

  @IsOptional()
  @IsDate()
  @Field(() => Date, { nullable: true })
  canceledAt?: Date;
}
