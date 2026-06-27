import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

@InputType()
export class UpdateServiceInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  title?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  description?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  iconUrl?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  priceType?: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  basePrice?: number;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  currency?: string;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isActive?: boolean;
}
