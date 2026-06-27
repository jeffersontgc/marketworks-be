import { InputType, Field } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { NotificationType } from '../../../utils/enums';

@InputType()
export class CreateNotificationInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  userUuid: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  title: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  message: string;

  @IsNotEmpty()
  @IsEnum(NotificationType)
  @Field(() => NotificationType)
  type: NotificationType;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  redirectUuid?: string;
}
