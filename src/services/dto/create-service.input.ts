import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceScheduleInput } from './service-schedule.input';
import { ServiceAttributeValueInput } from './service-attribute-value.input';

@InputType()
export class CreateServiceInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  title: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  description: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  iconUrl?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  photo?: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  priceType: string;

  @IsOptional()
  @Field(() => Float, { nullable: true })
  basePrice?: number;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  currency?: string;

  /** UUID del profesional propietario del servicio */
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  professionalUuid: string;

  /** UUID del oficio (Work) al que pertenece el servicio. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  workUuid?: string;

  /** Valores de los atributos especializados del oficio. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceAttributeValueInput)
  @Field(() => [ServiceAttributeValueInput], { nullable: true })
  attributes?: ServiceAttributeValueInput[];

  /** Horario de atención por día (lunes a domingo). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceScheduleInput)
  @Field(() => [ServiceScheduleInput], { nullable: true })
  schedules?: ServiceScheduleInput[];

  /** Zonas de cobertura donde aplica el servicio. Vacío = toda la cobertura. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  @Field(() => [String], { nullable: true })
  coverageUuids?: string[];
}
