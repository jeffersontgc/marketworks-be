import { ObjectType, Field, Float } from '@nestjs/graphql';
import { User } from '../../users/entities/user.entity';

/** Profesional en el mapa "cerca de usted". */
@ObjectType()
export class NearbyProfessional {
  @Field(() => User)
  professional: User;

  /** Distancia desde el punto del cliente (km, un decimal). */
  @Field(() => Float)
  distanceKm: number;

  /** Ubicación pública aproximada (~550 m): para el pin, nunca la exacta. */
  @Field(() => Float)
  approxLatitude: number;

  @Field(() => Float)
  approxLongitude: number;

  /** Precio base más bajo de sus servicios activos ("desde C$…"). */
  @Field(() => Float, { nullable: true })
  fromPrice: number | null;

  @Field(() => Boolean)
  isAvailableToday: boolean;
}
