import { InputType, Field, Int } from '@nestjs/graphql';
import { IsNotEmpty, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

@InputType()
export class CreateReviewInput {
  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  bookingUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  clientUuid: string;

  @IsNotEmpty()
  @IsUUID()
  @Field(() => String)
  professionalUuid: string;

  @Min(1)
  @Max(5)
  @Field(() => Int)
  rating: number;

  @IsOptional()
  @IsString()
  @Field(() => String, { nullable: true })
  comment?: string;
}
