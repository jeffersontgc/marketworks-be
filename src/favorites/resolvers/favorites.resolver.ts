import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { FavoritesService } from '../services/favorites.service';
import {
  FavoriteUuids,
  FavoriteProfessionalsPaginated,
} from '../models/favorites';
import { ServicesPaginated } from '../../services/models/services';
import { SuccessResponse } from '../../utils/models/success';

@Resolver()
export class FavoritesResolver {
  constructor(private readonly favoritesService: FavoritesService) {}

  /** Marca/desmarca un servicio favorito. status: added | removed. */
  @Mutation(() => SuccessResponse)
  toggleServiceFavorite(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('serviceUuid', { type: () => String }) serviceUuid: string,
  ) {
    return this.favoritesService.toggleService(userUuid, serviceUuid);
  }

  /** Marca/desmarca un profesional favorito. status: added | removed. */
  @Mutation(() => SuccessResponse)
  toggleProfessionalFavorite(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.favoritesService.toggleProfessional(userUuid, professionalUuid);
  }

  /** UUIDs favoritos del usuario (para pintar corazones en las cards). */
  @Query(() => FavoriteUuids, { name: 'myFavoriteUuids' })
  myFavoriteUuids(
    @Args('userUuid', { type: () => String }) userUuid: string,
  ) {
    return this.favoritesService.getUuids(userUuid);
  }

  /** Servicios favoritos del usuario (paginado). */
  @Query(() => ServicesPaginated, { name: 'myFavoriteServices' })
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
  @Query(() => FavoriteProfessionalsPaginated, { name: 'myFavoriteProfessionals' })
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
