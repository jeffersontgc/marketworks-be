import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { Conversation } from '../entities/conversation.entity';
import { ConversationsService } from '../services/conversations.service';
import { ConversationsPaginated } from '../models/conversations';
import { CreateConversationInput } from '../dto/create-conversation.input';
import { CreateMessageInput } from '../dto/create-message.input';
import { FetchConversationsArgs } from '../dto/fetch-conversations.args';
import { SuccessResponse } from '../../utils/models/success';
import { ContactProfessionalResponse } from '../models/contact-professional.response';

@Resolver(() => Conversation)
export class ConversationsResolver {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Query(() => ConversationsPaginated, { name: 'conversations' })
  findAll(@Args() args: FetchConversationsArgs) {
    return this.conversationsService.findAll(args);
  }

  @Query(() => Conversation, { name: 'conversation' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.conversationsService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  createConversation(@Args('input') input: CreateConversationInput) {
    return this.conversationsService.create(input);
  }

  /** El cliente contacta a un profesional desde un servicio (1 sola llamada). */
  @Mutation(() => ContactProfessionalResponse)
  contactProfessional(
    @Args('clientUuid', { type: () => String }) clientUuid: string,
    @Args('serviceUuid', { type: () => String }) serviceUuid: string,
    @Args('scheduledDate', { type: () => String, nullable: true })
    scheduledDate?: string,
    @Args('addressUuid', { type: () => String, nullable: true })
    addressUuid?: string,
  ) {
    return this.conversationsService.contactProfessional(
      clientUuid,
      serviceUuid,
      scheduledDate,
      addressUuid,
    );
  }

  @Mutation(() => SuccessResponse)
  async sendMessage(
    @Args('input') input: CreateMessageInput,
  ): Promise<SuccessResponse> {
    const message = await this.conversationsService.sendMessage(input);
    return { status: 'ok', uuid: message.uuid };
  }

  @Mutation(() => SuccessResponse)
  markConversationAsRead(
    @Args('conversationUuid', { type: () => String }) conversationUuid: string,
    @Args('userUuid', { type: () => String }) userUuid: string,
  ) {
    return this.conversationsService.markConversationAsRead(
      conversationUuid,
      userUuid,
    );
  }

  @Mutation(() => SuccessResponse)
  respondToOffer(
    @Args('messageUuid', { type: () => String }) messageUuid: string,
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('accept', { type: () => Boolean }) accept: boolean,
  ) {
    return this.conversationsService.respondToOffer(
      messageUuid,
      userUuid,
      accept,
    );
  }
}
