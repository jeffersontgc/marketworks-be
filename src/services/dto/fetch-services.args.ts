import { ArgsType, Field, Int, Float } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceAttributeFilterInput } from './service-attribute-filter.input';
import {
  ServiceAttributeNumericFilterInput,
  ServiceAttributeBooleanFilterInput,
} from './service-attribute-advanced-filters.input';

@ArgsType()
export class FetchServicesArgs {
  @Min(1)
  @Field(() => Int, { defaultValue: 1 })
  page: number = 1;

  @Min(1)
  @Field(() => Int, { defaultValue: 20 })
  take: number = 20;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  search?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  professionalUuid?: string;

  /** Filtra por oficio (Work). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  workUuid?: string;

  /** Filtros facetados por atributos de selección del oficio. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceAttributeFilterInput)
  @Field(() => [ServiceAttributeFilterInput], { nullable: true })
  attributeFilters?: ServiceAttributeFilterInput[];

  /** Filtros por atributos numéricos (ej. experiencia mínima). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceAttributeNumericFilterInput)
  @Field(() => [ServiceAttributeNumericFilterInput], { nullable: true })
  numericFilters?: ServiceAttributeNumericFilterInput[];

  /** Filtros por atributos booleanos (ej. a domicilio). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceAttributeBooleanFilterInput)
  @Field(() => [ServiceAttributeBooleanFilterInput], { nullable: true })
  booleanFilters?: ServiceAttributeBooleanFilterInput[];

  // ── Filtros del profesional ──────────────────────────────────────────────
  /** Solo profesionales verificados. */
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  verifiedOnly?: boolean;

  /** Solo profesionales bilingües. */
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  bilingual?: boolean;

  /** Solo profesionales que atienden emergencias. */
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  handlesEmergencies?: boolean;

  /** Idiomas que debe manejar el profesional (al menos uno). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Field(() => [String], { nullable: true })
  languages?: string[];

  /** Departamento / ciudad del profesional. */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  cityUuid?: string;

  /** Municipio del profesional (opcional, dentro de la ciudad). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  municipalityUuid?: string;

  /** Calificación promedio mínima (1-5). */
  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  minRating?: number;

  // ── Filtros del servicio ───────────────────────────────────────────────────
  /** Tipos de precio (fijo, por hora, negociable). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Field(() => [String], { nullable: true })
  priceTypes?: string[];

  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  minPrice?: number;

  @IsOptional()
  @IsNumber()
  @Field(() => Float, { nullable: true })
  maxPrice?: number;

  /** Solo servicios activos (búsqueda del cliente). */
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  onlyActive?: boolean;
}
