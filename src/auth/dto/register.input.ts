import { InputType, Field } from '@nestjs/graphql';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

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
}
