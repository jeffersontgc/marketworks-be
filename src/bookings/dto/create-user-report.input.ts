import { InputType, Field } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ReportReason } from '../../../utils/enums';

@InputType()
export class CreateUserReportInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  reporterUuid: string;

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
  @Field(() => String, { nullable: true })
  description?: string;
}
