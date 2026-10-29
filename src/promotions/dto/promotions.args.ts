import { ArgsType, Field, Float, Int } from '@nestjs/graphql';
import { IsLatitude, IsLongitude, IsOptional, Max, Min } from 'class-validator';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  MAX_NEARBY_RADIUS_KM,
} from '../../explore/explore.constants';

export const DEFAULT_PROMOTIONS_TAKE = 30;
export const MAX_PROMOTIONS_TAKE = 50;

@ArgsType()
export class NearbyPromotionsArgs {
  /** Punto del cliente (el mismo de Explorar: GPS, dirección o ciudad). */
  @IsLatitude()
  @Field(() => Float)
  latitude: number;

  @IsLongitude()
  @Field(() => Float)
  longitude: number;

  @Min(1)
  @Max(MAX_NEARBY_RADIUS_KM)
  @Field(() => Float, { defaultValue: DEFAULT_NEARBY_RADIUS_KM })
  radiusKm: number = DEFAULT_NEARBY_RADIUS_KM;

  @Min(1)
  @Max(MAX_PROMOTIONS_TAKE)
  @Field(() => Int, { defaultValue: DEFAULT_PROMOTIONS_TAKE })
  take: number = DEFAULT_PROMOTIONS_TAKE;
}

@ArgsType()
export class FavoritePromotionsArgs {
  /** Opcional: con el punto del cliente se calcula la distancia de cada promo. */
  @IsOptional()
  @IsLatitude()
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @Min(1)
  @Max(MAX_PROMOTIONS_TAKE)
  @Field(() => Int, { defaultValue: DEFAULT_PROMOTIONS_TAKE })
  take: number = DEFAULT_PROMOTIONS_TAKE;
}
