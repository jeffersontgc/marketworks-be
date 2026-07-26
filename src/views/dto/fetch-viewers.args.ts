import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsOptional, IsString, Min } from 'class-validator';

@ArgsType()
export class FetchViewersArgs {
  /** Vistas del perfil de este profesional (para la lista de perfil). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  professionalUuid?: string;

  /** Vistas de un servicio específico (para la lista por servicio). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  serviceUuid?: string;

  @Min(1)
  @Field(() => Int, { defaultValue: 1 })
  page: number = 1;

  @Min(1)
  @Field(() => Int, { defaultValue: 10 })
  take: number = 10;
}
