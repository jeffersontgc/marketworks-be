import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { UserRole } from '../../utils/enums';

@InputType()
export class CreateUserInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  firstname: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  lastname: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  phone: string;

  @IsNotEmpty()
  @IsEmail()
  @Field(() => String)
  email: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  password: string;

  @IsNotEmpty()
  @IsEnum(UserRole)
  @Field(() => UserRole)
  roleValue: UserRole;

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
