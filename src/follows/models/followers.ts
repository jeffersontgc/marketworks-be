import { ObjectType, Field, Int } from '@nestjs/graphql';

/** Un seguidor (datos del cliente que sigue al profesional). */
@ObjectType()
export class FollowerRow {
  /** uuid del registro de seguimiento. */
  @Field(() => String)
  uuid: string;

  @Field(() => String)
  firstname: string;

  @Field(() => String)
  lastname: string;

  @Field(() => String, { nullable: true })
  pictureProfile?: string | null;

  @Field(() => String, { nullable: true })
  cityName?: string | null;

  @Field(() => Date)
  followedAt: Date;
}

@ObjectType()
export class FollowersPaginated {
  @Field(() => [FollowerRow])
  data: FollowerRow[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;
}

/** Un profesional al que el cliente sigue. */
@ObjectType()
export class FollowingRow {
  /** uuid del registro de seguimiento. */
  @Field(() => String)
  uuid: string;

  /** uuid del profesional (para navegar a su perfil). */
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

  @Field(() => Date)
  followedAt: Date;
}

@ObjectType()
export class FollowingPaginated {
  @Field(() => [FollowingRow])
  data: FollowingRow[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;
}
