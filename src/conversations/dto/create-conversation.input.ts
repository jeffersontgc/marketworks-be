import { InputType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsUUID } from 'class-validator';

@InputType()
export class CreateConversationInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  bookingUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  clientUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  professionalUuid: string;
}
