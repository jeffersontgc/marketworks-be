import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MessageType } from '../../utils/enums';
import { MessageFileInput } from './message-file.input';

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
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MessageFileInput)
  @Field(() => [MessageFileInput], { nullable: true })
  files?: MessageFileInput[];
}
