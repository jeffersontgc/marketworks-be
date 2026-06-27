import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Booking } from '../entities/booking.entity';

@ObjectType()
export class BookingsPaginated {
  @Field(() => [Booking])
  data: Booking[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  prevPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;

  @Field(() => Int, { nullable: true })
  lastPage: number | null;
}
