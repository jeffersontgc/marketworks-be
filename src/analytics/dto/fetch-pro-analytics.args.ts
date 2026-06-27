import { ArgsType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

@ArgsType()
export class FetchProAnalyticsArgs {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  professionalUuid: string;
}
