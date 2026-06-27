import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { MessageType } from '../../../utils/enums';

@InputType()
export class CreateMessageInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  conversationUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  senderUuid: string;

  @IsNotEmpty()
  @IsEnum(MessageType)
  @Field(() => MessageType)
  messageType: MessageType;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  content?: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  offerAmount?: number;

  @IsOptional()
  @IsString()
  @Field(() => [String], { nullable: true })
  fileUrls?: string[];
}
