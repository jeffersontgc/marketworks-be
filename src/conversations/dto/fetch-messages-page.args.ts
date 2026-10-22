import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsOptional, IsUUID, Max, Min } from 'class-validator';

export const DEFAULT_MESSAGES_PAGE_SIZE = 30;
export const MAX_MESSAGES_PAGE_SIZE = 100;

@ArgsType()
export class FetchMessagesPageArgs {
  @Min(1)
  @Max(MAX_MESSAGES_PAGE_SIZE)
  @Field(() => Int, { defaultValue: DEFAULT_MESSAGES_PAGE_SIZE })
  take: number = DEFAULT_MESSAGES_PAGE_SIZE;

  /** Cursor: trae los mensajes anteriores a este (el más antiguo que ya tiene la app). */
  @IsOptional()
  @IsUUID()
  @Field(() => String, { nullable: true })
  beforeUuid?: string;
}
