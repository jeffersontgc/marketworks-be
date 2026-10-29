import { Resolver, Query, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { PromotionsService } from '../services/promotions.service';
import {
  FavoritePromotionsArgs,
  NearbyPromotionsArgs,
} from '../dto/promotions.args';
import { Promotion } from '../models/promotion';

/** Pestaña Promociones del cliente: de sus favoritos y cerca de usted. */
@Resolver()
@UseGuards(GqlAuthGuard)
export class PromotionsResolver {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Query(() => [Promotion], { name: 'nearbyPromotions' })
  findNearby(@Args() args: NearbyPromotionsArgs) {
    return this.promotionsService.findNearby(args);
  }

  /** Siempre las del usuario de la sesión (no recibe un uuid de otro). */
  @Query(() => [Promotion], { name: 'favoritePromotions' })
  findFavorites(
    @Args() args: FavoritePromotionsArgs,
    @CurrentUser() user: ValidatedUser,
  ) {
    return this.promotionsService.findFavorites(user.uuid, args);
  }
}
