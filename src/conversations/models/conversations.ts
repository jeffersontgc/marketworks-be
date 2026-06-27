import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Conversation } from '../entities/conversation.entity';

@ObjectType()
export class ConversationsPaginated {
  @Field(() => [Conversation])
  data: Conversation[];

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
