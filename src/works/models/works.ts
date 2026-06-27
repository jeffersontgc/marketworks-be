import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Work } from '../entities/work.entity';

@ObjectType()
export class WorksPaginated {
  @Field(() => [Work])
  data: Work[];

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
