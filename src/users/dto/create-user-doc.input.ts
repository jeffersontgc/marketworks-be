import { InputType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';

/**
 * Input para registrar un documento del profesional autenticado.
 * `fileUrl` se obtiene subiendo el archivo a /files/uploadFile (S3).
 */
@InputType()
export class CreateUserDocInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  documentType: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  fileUrl: string;
}
