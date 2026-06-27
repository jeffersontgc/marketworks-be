import { InputType, Field } from '@nestjs/graphql';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

@InputType()
export class RegisterInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  firstname: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  lastname: string;

  @IsNotEmpty()
  @IsEmail()
  @Field(() => String)
  email: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @Field(() => String)
  password: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  phone?: string;
}
