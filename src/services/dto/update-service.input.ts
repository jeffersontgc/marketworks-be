import { InputType, Field, Float } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceScheduleInput } from './service-schedule.input';
import { ServiceAttributeValueInput } from './service-attribute-value.input';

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
  photo?: string;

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

  /** Cambia el oficio del servicio si se provee. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  workUuid?: string;

  /** Reemplaza por completo el horario del servicio si se provee. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceScheduleInput)
  @Field(() => [ServiceScheduleInput], { nullable: true })
  schedules?: ServiceScheduleInput[];

  /** Reemplaza los valores de atributos del servicio si se provee. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceAttributeValueInput)
  @Field(() => [ServiceAttributeValueInput], { nullable: true })
  attributes?: ServiceAttributeValueInput[];

  /** Reemplaza las zonas del servicio si se provee. Vacío = toda la cobertura. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  @Field(() => [String], { nullable: true })
  coverageUuids?: string[];
}
