import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { Subscription } from '../entities/subscription.entity';
import { SubscriptionsService } from '../services/subscriptions.service';
import { SubscriptionsPaginated } from '../models/subscriptions';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';
import { SuccessResponse } from '../../../utils/models/success';

@Resolver(() => Subscription)
export class SubscriptionsResolver {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Query(() => SubscriptionsPaginated, { name: 'subscriptions' })
  findAll(@Args() args: FetchSubscriptionsArgs) {
    return this.subscriptionsService.findAll(args);
  }

  @Query(() => Subscription, { name: 'subscription' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.subscriptionsService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  createSubscription(@Args('input') input: CreateSubscriptionInput) {
    return this.subscriptionsService.create(input);
  }

  @Mutation(() => SuccessResponse)
  updateSubscription(@Args('input') input: UpdateSubscriptionInput) {
    return this.subscriptionsService.update(input);
  }
}
