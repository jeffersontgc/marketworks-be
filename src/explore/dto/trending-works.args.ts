import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsOptional, IsUUID, Max, Min } from 'class-validator';
import {
  DEFAULT_TRENDING_LIMIT,
  MAX_TRENDING_LIMIT,
} from '../explore.constants';

@ArgsType()
export class TrendingWorksArgs {
  /** Ciudad del cliente; sin ella, la tendencia es nacional. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  cityUuid?: string;

  @Min(1)
  @Max(MAX_TRENDING_LIMIT)
  @Field(() => Int, { defaultValue: DEFAULT_TRENDING_LIMIT })
  limit: number = DEFAULT_TRENDING_LIMIT;
}
