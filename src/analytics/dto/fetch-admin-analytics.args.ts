import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsOptional, IsString } from 'class-validator';

@ArgsType()
export class FetchAdminAnalyticsArgs {
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  endDate?: string;
}
