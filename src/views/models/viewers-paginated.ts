import { ObjectType, Field, Int } from '@nestjs/graphql';
import { ViewRecord } from '../entities/view-record.entity';

@ObjectType()
export class ViewersPaginated {
  @Field(() => [ViewRecord])
  data: ViewRecord[];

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
