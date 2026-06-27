import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { BanStatus } from '../../../utils/enums';

@InputType()
export class UpdateUserInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  firstname?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  lastname?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  phone?: string;

  @IsOptional()
  @IsEmail()
  @Field(() => String, { nullable: true })
  email?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  profilePhoto?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  address?: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isVerified?: boolean;

  @IsOptional()
  @IsEnum(BanStatus)
  @Field(() => BanStatus, { nullable: true })
  banType?: BanStatus;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  workTypeUuid?: string;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  cityUuid?: string;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  municipalityUuid?: string;
}
