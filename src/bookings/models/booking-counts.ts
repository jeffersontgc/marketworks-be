import { ObjectType, Field, Int } from '@nestjs/graphql';

/** Conteos por filtro de la lista "Mis reservas" (sobre TODO el historial). */
@ObjectType()
export class BookingCounts {
  @Field(() => Int)
  all: number;

  @Field(() => Int)
  active: number;

  @Field(() => Int)
  completed: number;

  @Field(() => Int)
  cancelled: number;
}
