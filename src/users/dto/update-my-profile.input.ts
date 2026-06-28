import { InputType, Field } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { LocationInput } from './location.input';

/**
 * Input para que el usuario autenticado edite su propio perfil.
 * No incluye `uuid` (se toma del token) ni campos administrativos
 * (isVerified, banType) — esos solo los gestiona un admin.
 */
@InputType()
export class UpdateMyProfileInput {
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
  @IsString()
  @Field(() => String, { nullable: true })
  description?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  profilePhoto?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  address?: string;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  handlesEmergencies?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isBilingual?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Field(() => [String], { nullable: true })
  languages?: string[];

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

  /** Ubicación precisa del usuario (lat/long), capturada con su consentimiento. */
  @IsOptional()
  @ValidateNested()
  @Type(() => LocationInput)
  @Field(() => LocationInput, { nullable: true })
  location?: LocationInput;
}
