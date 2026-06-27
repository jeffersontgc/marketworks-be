import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Subscription } from '../entities/subscription.entity';

@ObjectType()
export class SubscriptionsPaginated {
  @Field(() => [Subscription])
  data: Subscription[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  prevPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;

  @Field(() => Int, { nullable: true })
  lastPage: number | null;
}
