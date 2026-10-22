import { InputType, Field } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ReportReason } from '../../utils/enums';

export const MAX_REPORT_DESCRIPTION_LENGTH = 1000;

@InputType()
export class CreateUserReportInput {
  /** @deprecated Se ignora: quien reporta sale del token. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, {
    nullable: true,
    deprecationReason: 'Quien reporta se toma del token de sesión.',
  })
  reporterUuid?: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  reportedUuid: string;

  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  bookingUuid?: string;

  @IsNotEmpty()
  @IsEnum(ReportReason)
  @Field(() => ReportReason)
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_REPORT_DESCRIPTION_LENGTH)
  @Field(() => String, { nullable: true })
  description?: string;
}
