import { InputType, Field } from '@nestjs/graphql';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { DayOfWeek } from '../../utils/enums';

@InputType()
export class ServiceScheduleInput {
  @IsEnum(DayOfWeek)
  @Field(() => DayOfWeek)
  dayOfWeek: DayOfWeek;

  @IsBoolean()
  @Field(() => Boolean)
  enabled: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'startTime debe tener formato HH:mm',
  })
  @Field(() => String, { nullable: true })
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'endTime debe tener formato HH:mm',
  })
  @Field(() => String, { nullable: true })
  endTime?: string;
}
