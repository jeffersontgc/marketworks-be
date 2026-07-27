import { ObjectType, Field, Int, Float } from '@nestjs/graphql';

/** UUIDs favoritos del usuario: una sola query liviana para pintar corazones. */
@ObjectType()
export class FavoriteUuids {
  @Field(() => [String])
  serviceUuids: string[];

  @Field(() => [String])
  professionalUuids: string[];
}

/** Profesional favorito (datos listos para la card de la lista). */
@ObjectType()
export class FavoriteProfessionalRow {
  /** uuid del registro de favorito. */
  @Field(() => String)
  uuid: string;

  @Field(() => String)
  professionalUuid: string;

  @Field(() => String)
  firstname: string;

  @Field(() => String)
  lastname: string;

  @Field(() => String, { nullable: true })
  pictureProfile?: string | null;

  @Field(() => Boolean)
  isVerified: boolean;

  @Field(() => String, { nullable: true })
  profession?: string | null;

  @Field(() => String, { nullable: true })
  cityName?: string | null;

  @Field(() => Float)
  rating: number;

  @Field(() => Int)
  reviewsCount: number;
}

@ObjectType()
export class FavoriteProfessionalsPaginated {
  @Field(() => [FavoriteProfessionalRow])
  data: FavoriteProfessionalRow[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;
}
