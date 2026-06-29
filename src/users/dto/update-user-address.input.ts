import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

@InputType()
export class UpdateUserAddressInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  label?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  reference?: string;

  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isDefault?: boolean;
}
