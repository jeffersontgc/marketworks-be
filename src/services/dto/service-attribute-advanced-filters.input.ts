import { InputType, Field, Float } from '@nestjs/graphql';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** Filtro por atributo numérico (ej. experiencia mínima). */
@InputType()
export class ServiceAttributeNumericFilterInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  key: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  min?: number;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  max?: number;
}

/** Filtro por atributo booleano (ej. a domicilio = sí). */
@InputType()
export class ServiceAttributeBooleanFilterInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  key: string;

  @IsBoolean()
  @Field(() => Boolean)
  value: boolean;
}
