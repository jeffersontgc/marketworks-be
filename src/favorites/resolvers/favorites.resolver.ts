import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import {
  OwnUserArgs,
  OwnUserArgsGuard,
} from '../../auth/guards/own-user-args.guard';
import { FavoritesService } from '../services/favorites.service';
import {
  FavoriteUuids,
  FavoriteProfessionalsPaginated,
} from '../models/favorites';
import { ServicesPaginated } from '../../services/models/services';
import { SuccessResponse } from '../../utils/models/success';

/**
 * Favoritos del usuario. Todo exige sesión y `userUuid` debe ser el propio
 * (nadie lee ni modifica los favoritos de otro).
 */
@Resolver()
@UseGuards(GqlAuthGuard, OwnUserArgsGuard)
export class FavoritesResolver {
  constructor(private readonly favoritesService: FavoritesService) {}

  /** Marca/desmarca un servicio favorito. status: added | removed. */
  @Mutation(() => SuccessResponse)
  @OwnUserArgs('userUuid')
  toggleServiceFavorite(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('serviceUuid', { type: () => String }) serviceUuid: string,
  ) {
    return this.favoritesService.toggleService(userUuid, serviceUuid);
  }

  /** Marca/desmarca un profesional favorito. status: added | removed. */
  @Mutation(() => SuccessResponse)
  // `professionalUuid` es el profesional que se guarda, no quien guarda.
  @OwnUserArgs('userUuid')
  toggleProfessionalFavorite(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.favoritesService.toggleProfessional(userUuid, professionalUuid);
  }

  /** UUIDs favoritos del usuario (para pintar corazones en las cards). */
  @Query(() => FavoriteUuids, { name: 'myFavoriteUuids' })
  @OwnUserArgs('userUuid')
  myFavoriteUuids(@Args('userUuid', { type: () => String }) userUuid: string) {
    return this.favoritesService.getUuids(userUuid);
  }

  /** Servicios favoritos del usuario (paginado). */
  @Query(() => ServicesPaginated, { name: 'myFavoriteServices' })
  @OwnUserArgs('userUuid')
  myFavoriteServices(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.favoritesService.getFavoriteServices(userUuid, page, take);
  }

  /** Profesionales favoritos del usuario (paginado). */
  @Query(() => FavoriteProfessionalsPaginated, {
    name: 'myFavoriteProfessionals',
  })
  @OwnUserArgs('userUuid')
  myFavoriteProfessionals(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.favoritesService.getFavoriteProfessionals(userUuid, page, take);
  }
}
