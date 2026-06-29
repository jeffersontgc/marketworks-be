import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

/** Valor que el profesional asigna a un atributo del oficio del servicio. */
@InputType()
export class ServiceAttributeValueInput {
  /** Clave del atributo (ej. "vehiculos"). */
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  key: string;

  /** Opciones seleccionadas (SINGLE/MULTI). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Field(() => [String], { nullable: true })
  optionValues?: string[];

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  valueText?: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  valueNumber?: number;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  valueBool?: boolean;
}
