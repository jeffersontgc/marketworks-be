import { ObjectType, Field } from '@nestjs/graphql';

@ObjectType()
export class SuccessResponse {
  @Field(() => String)
  status: string;

  @Field(() => String, { nullable: true })
  uuid?: string;

  @Field(() => String, { nullable: true })
  message?: string;
}
