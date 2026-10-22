import { ObjectType, Field } from '@nestjs/graphql';
import { Message } from '../entities/message.entity';

/** Página del historial de un chat, en orden cronológico. */
@ObjectType()
export class MessagesPage {
  @Field(() => [Message])
  data: Message[];

  /** Hay mensajes más antiguos que el primero de `data`. */
  @Field(() => Boolean)
  hasMore: boolean;
}
