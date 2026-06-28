import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

@InputType()
export class UpdateCoverageInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allCoverage?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Field(() => String, { nullable: true })
  label?: string;

  @IsOptional()
  @IsLatitude()
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Field(() => Float, { nullable: true })
  radiusKm?: number;
}
