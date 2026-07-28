import { ArgsType, InputType, Field, Int } from '@nestjs/graphql';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  SupportTicketCategory,
  SupportTicketStatus,
  FaqAudience,
} from '../../utils/enums';

@InputType()
export class CreateSupportTicketInput {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  @Field(() => String)
  title: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  reason: string;

  @IsOptional()
  @IsEnum(SupportTicketCategory)
  @Field(() => SupportTicketCategory, { nullable: true })
  category?: SupportTicketCategory;
}

@ArgsType()
export class FetchSupportTicketsArgs {
  @IsOptional()
  @IsEnum(SupportTicketStatus)
  @Field(() => SupportTicketStatus, { nullable: true })
  status?: SupportTicketStatus;

  @Min(1)
  @Field(() => Int, { defaultValue: 1 })
  page: number = 1;

  @Min(1)
  @Field(() => Int, { defaultValue: 10 })
  take: number = 10;
}

@InputType()
export class RateSupportTicketInput {
  @IsUUID()
  @Field(() => String)
  ticketUuid: string;

  @IsInt()
  @Min(1)
  @Max(5)
  @Field(() => Int)
  rating: number;
}

@InputType()
export class CreateSupportFaqInput {
  @IsNotEmpty()
  @IsString()
  @MaxLength(500)
  @Field(() => String)
  question: string;

  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  answer: string;

  @IsOptional()
  @IsEnum(FaqAudience)
  @Field(() => FaqAudience, { nullable: true })
  audience?: FaqAudience;

  @IsOptional()
  @IsInt()
  @Field(() => Int, { nullable: true })
  sortOrder?: number;
}

@InputType()
export class UpdateSupportFaqInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Field(() => String, { nullable: true })
  question?: string;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  answer?: string;

  @IsOptional()
  @IsEnum(FaqAudience)
  @Field(() => FaqAudience, { nullable: true })
  audience?: FaqAudience;

  @IsOptional()
  @IsInt()
  @Field(() => Int, { nullable: true })
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  isActive?: boolean;
}

@InputType()
export class CreateSupportAgentInput {
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  @Field(() => String)
  firstname: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  @Field(() => String)
  lastname: string;

  @IsEmail()
  @Field(() => String)
  email: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @Field(() => String)
  password: string;
}

@InputType()
export class SetSupportAgentStatusInput {
  @IsUUID()
  @Field(() => String)
  uuid: string;

  /** false = suspender (no podrá iniciar sesión); true = reactivar. */
  @IsBoolean()
  @Field(() => Boolean)
  active: boolean;
}
