import { Resolver, Query, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { ExploreService } from '../services/explore.service';
import { NearbyProfessionalsArgs } from '../dto/nearby-professionals.args';
import { TrendingWorksArgs } from '../dto/trending-works.args';
import { NearbyProfessional } from '../models/nearby-professional';
import { TrendingWork } from '../models/trending-work';

/** Descubrimiento del cliente: mapa de cercanos y tendencias por zona. */
@Resolver()
@UseGuards(GqlAuthGuard)
export class ExploreResolver {
  constructor(private readonly exploreService: ExploreService) {}

  @Query(() => [NearbyProfessional], { name: 'nearbyProfessionals' })
  findNearbyProfessionals(@Args() args: NearbyProfessionalsArgs) {
    return this.exploreService.findNearbyProfessionals(args);
  }

  @Query(() => [TrendingWork], { name: 'trendingWorks' })
  findTrendingWorks(@Args() args: TrendingWorksArgs) {
    return this.exploreService.findTrendingWorks(args);
  }
}
