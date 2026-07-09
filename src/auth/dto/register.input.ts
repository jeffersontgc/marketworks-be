import { InputType, Field } from '@nestjs/graphql';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { LocationInput } from '../../users/dto/location.input';

@InputType()
export class RegisterInput {
  @ApiProperty({
    description: 'Nombre del usuario',
    example: 'Juan',
  })
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  firstname: string;

  @ApiProperty({
    description: 'Apellido del usuario',
    example: 'Pérez',
  })
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  lastname: string;

  @ApiProperty({
    description: 'Correo electrónico del usuario',
    example: 'juan.perez@example.com',
  })
  @IsNotEmpty()
  @IsEmail()
  @Field(() => String)
  email: string;

  @ApiProperty({
    description: 'Contraseña para la cuenta, mínimo 8 caracteres',
    example: 'seguraPass123',
    minLength: 8,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @Field(() => String)
  password: string;

  @ApiPropertyOptional({
    description: 'Número de teléfono (opcional)',
    example: '+56912345678',
  })
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  phone?: string;

  @ApiProperty({
    description: 'Ubicación precisa del usuario (obligatoria al registrarse)',
  })
  @IsNotEmpty()
  @IsObject()
  @ValidateNested()
  @Type(() => LocationInput)
  @Field(() => LocationInput)
  location: LocationInput;

  @ApiProperty({ description: 'UUID del departamento (ciudad) del usuario' })
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  cityUuid: string;

  @ApiProperty({ description: 'UUID del municipio del usuario' })
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  municipalityUuid: string;

  // ─── Campos opcionales del profesional (perfil inicial) ───────────────────────

  @ApiPropertyOptional({ description: 'UUID del oficio principal' })
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  workTypeUuid?: string;

  @ApiPropertyOptional({ description: 'Idiomas que habla' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Field(() => [String], { nullable: true })
  languages?: string[];

  @ApiPropertyOptional({ description: 'Indica si es bilingüe' })
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isBilingual?: boolean;

  @ApiPropertyOptional({ description: 'Indica si atiende emergencias' })
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  handlesEmergencies?: boolean;
}
