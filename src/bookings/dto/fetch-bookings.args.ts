import { ArgsType, Field, Int } from '@nestjs/graphql';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { BookingSort, BookingStatus } from '../../utils/enums';

export const MAX_BOOKINGS_PAGE_SIZE = 100;

@ArgsType()
export class FetchBookingsArgs {
  @Min(1)
  @Field(() => Int, { defaultValue: 1 })
  page: number = 1;

  @Min(1)
  @Max(MAX_BOOKINGS_PAGE_SIZE)
  @Field(() => Int, { defaultValue: 20 })
  take: number = 20;

  @IsOptional()
  @IsEnum(BookingStatus)
  @Field(() => BookingStatus, { nullable: true })
  status?: BookingStatus;

  /** Varios estados a la vez (p. ej. el filtro "Activas"). Se combina con `status`. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(Object.keys(BookingStatus).length)
  @IsEnum(BookingStatus, { each: true })
  @Field(() => [BookingStatus], { nullable: true })
  statuses?: BookingStatus[];

  @IsOptional()
  @IsEnum(BookingSort)
  @Field(() => BookingSort, { defaultValue: BookingSort.CREATED_DESC })
  sort: BookingSort = BookingSort.CREATED_DESC;

  /** Si no es admin, debe ser el propio usuario. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  clientUuid?: string;

  /** Si no es admin, debe ser el propio usuario. */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  professionalUuid?: string;
}
