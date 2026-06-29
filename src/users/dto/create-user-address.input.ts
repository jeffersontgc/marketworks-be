import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

@InputType()
export class CreateUserAddressInput {
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  label?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  reference?: string;

  @IsNotEmpty()
  @IsNumber()
  @Field(() => Float)
  latitude: number;

  @IsNotEmpty()
  @IsNumber()
  @Field(() => Float)
  longitude: number;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isDefault?: boolean;
}
