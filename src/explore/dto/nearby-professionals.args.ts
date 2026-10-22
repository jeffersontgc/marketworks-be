import { ArgsType, Field, Float, Int } from '@nestjs/graphql';
import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  DEFAULT_NEARBY_RESULTS,
  MAX_NEARBY_RADIUS_KM,
  MAX_NEARBY_RESULTS,
} from '../explore.constants';

@ArgsType()
export class NearbyProfessionalsArgs {
  /** Punto del cliente (GPS, su dirección o el centro de su ciudad). */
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

  /** Con algún servicio habilitado en el horario de hoy (hora de Nicaragua). */
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  availableToday?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  verifiedOnly?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  handlesEmergencies?: boolean;

  @IsOptional()
  @Min(1)
  @Max(5)
  @Field(() => Float, { nullable: true })
  minRating?: number;

  /** Solo quienes ofrecen este oficio. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  workUuid?: string;

  @Min(1)
  @Max(MAX_NEARBY_RESULTS)
  @Field(() => Int, { defaultValue: DEFAULT_NEARBY_RESULTS })
  take: number = DEFAULT_NEARBY_RESULTS;
}
