import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { FollowsService } from '../services/follows.service';
import { FollowersPaginated, FollowingPaginated } from '../models/followers';
import { SuccessResponse } from '../../utils/models/success';

@Resolver()
export class FollowsResolver {
  constructor(private readonly followsService: FollowsService) {}

  @Mutation(() => SuccessResponse)
  followProfessional(
    @Args('followerUuid', { type: () => String }) followerUuid: string,
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.followsService.follow(followerUuid, professionalUuid);
  }

  @Mutation(() => SuccessResponse)
  unfollowProfessional(
    @Args('followerUuid', { type: () => String }) followerUuid: string,
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.followsService.unfollow(followerUuid, professionalUuid);
  }

  @Query(() => Boolean, { name: 'isFollowing' })
  isFollowing(
    @Args('followerUuid', { type: () => String }) followerUuid: string,
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.followsService.isFollowing(followerUuid, professionalUuid);
  }

  /** Lista de seguidores del profesional. Solo Pro y dueño. */
  @Query(() => FollowersPaginated, { name: 'followers' })
  @UseGuards(GqlAuthGuard, ProSubscriptionGuard)
  followers(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.followsService.getFollowers(professionalUuid, page, take);
  }

  /** Profesionales que un cliente sigue ("Siguiendo" en su perfil). */
  @Query(() => FollowingPaginated, { name: 'following' })
  following(
    @Args('followerUuid', { type: () => String }) followerUuid: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.followsService.getFollowing(followerUuid, page, take);
  }
}
