import { InputType, Field } from '@nestjs/graphql';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ViewType } from '../../utils/enums';

@InputType()
export class RegisterViewInput {
  /** Cliente que visualiza. */
  @IsString()
  @Field(() => String)
  viewerUuid: string;

  @IsEnum(ViewType)
  @Field(() => ViewType)
  type: ViewType;

  /** Profesional cuyo perfil se vio (requerido para type=PROFILE). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  professionalUuid?: string;

  /** Servicio visto (requerido para type=SERVICE; el profesional se deriva de él). */
  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  serviceUuid?: string;
}
