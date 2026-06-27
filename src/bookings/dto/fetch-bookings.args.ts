import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsEnum, IsOptional, IsString, Min } from 'class-validator';
import { BookingStatus } from '../../../utils/enums';

@ArgsType()
export class FetchBookingsArgs {
  @Min(1)
  @Field(() => Int, { defaultValue: 1 })
  page: number = 1;

  @Min(1)
  @Field(() => Int, { defaultValue: 20 })
  take: number = 20;

  @IsOptional()
  @IsEnum(BookingStatus)
  @Field(() => BookingStatus, { nullable: true })
  status?: BookingStatus;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  clientUuid?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  professionalUuid?: string;
}
