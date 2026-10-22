import {
  Resolver,
  Query,
  Mutation,
  Args,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import {
  OwnUserArgs,
  OwnUserArgsGuard,
} from '../../auth/guards/own-user-args.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { UserRole } from '../../utils/enums';
import { Conversation } from '../entities/conversation.entity';
import { ConversationsService } from '../services/conversations.service';
import { ConversationsPaginated } from '../models/conversations';
import { CreateConversationInput } from '../dto/create-conversation.input';
import { CreateMessageInput } from '../dto/create-message.input';
import { FetchConversationsArgs } from '../dto/fetch-conversations.args';
import { FetchMessagesPageArgs } from '../dto/fetch-messages-page.args';
import { MessagesPage } from '../models/messages-page';
import { SuccessResponse } from '../../utils/models/success';
import { ContactProfessionalResponse } from '../models/contact-professional.response';

/**
 * Mensajería. Todo exige sesión: los uuids de usuario del input deben ser el
 * propio, y cada operación sobre una conversación exige participar en ella.
 */
@Resolver(() => Conversation)
@UseGuards(GqlAuthGuard, OwnUserArgsGuard)
export class ConversationsResolver {
  constructor(private readonly conversationsService: ConversationsService) {}

  /** Conversaciones del propio usuario (sin `userUuid`, se acota a él; el admin ve todas). */
  @Query(() => ConversationsPaginated, { name: 'conversations' })
  @OwnUserArgs('userUuid')
  findAll(
    @Args() args: FetchConversationsArgs,
    @CurrentUser() user: ValidatedUser,
  ) {
    const isAdmin = user.role === UserRole.ADMIN;
    return this.conversationsService.findAll({
      ...args,
      userUuid: args.userUuid ?? (isAdmin ? undefined : user.uuid),
    });
  }

  @Query(() => Conversation, { name: 'conversation' })
  async findOne(
    @Args('uuid', { type: () => String }) uuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    // El panel de soporte también lee los chats de SOPORTE.
    await this.conversationsService.assertCanAccess(uuid, user, true);
    return this.conversationsService.findOne(uuid);
  }

  /**
   * Historial paginado (los más recientes primero en llegar, en orden
   * cronológico). El acceso ya lo validó la consulta que devolvió la conversación.
   */
  @ResolveField(() => MessagesPage)
  messagePage(
    @Parent() conversation: Conversation,
    @Args() args: FetchMessagesPageArgs,
  ) {
    return this.conversationsService.findMessagesPage(
      conversation.id,
      args.take,
      args.beforeUuid,
    );
  }

  /** Alta manual de conversaciones: administración (la app usa contactProfessional). */
  @Mutation(() => SuccessResponse)
  @UseGuards(AdminRoleGuard)
  createConversation(@Args('input') input: CreateConversationInput) {
    return this.conversationsService.create(input);
  }

  /** El cliente contacta a un profesional desde un servicio (1 sola llamada). */
  @Mutation(() => ContactProfessionalResponse)
  @OwnUserArgs('clientUuid')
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
  @OwnUserArgs('input.senderUuid')
  async sendMessage(
    @Args('input') input: CreateMessageInput,
    @CurrentUser() user: ValidatedUser,
  ): Promise<SuccessResponse> {
    await this.conversationsService.assertCanAccess(
      input.conversationUuid,
      user,
    );
    const message = await this.conversationsService.sendMessage(input);
    return { status: 'ok', uuid: message.uuid };
  }

  @Mutation(() => SuccessResponse)
  @OwnUserArgs('userUuid')
  async markConversationAsRead(
    @Args('conversationUuid', { type: () => String }) conversationUuid: string,
    @Args('userUuid', { type: () => String }) userUuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    await this.conversationsService.assertCanAccess(conversationUuid, user);
    return this.conversationsService.markConversationAsRead(
      conversationUuid,
      userUuid,
    );
  }

  @Mutation(() => SuccessResponse)
  @OwnUserArgs('userUuid')
  async respondToOffer(
    @Args('messageUuid', { type: () => String }) messageUuid: string,
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('accept', { type: () => Boolean }) accept: boolean,
    @CurrentUser() user: ValidatedUser,
  ) {
    await this.conversationsService.assertCanAccessMessage(messageUuid, user);
    return this.conversationsService.respondToOffer(
      messageUuid,
      userUuid,
      accept,
    );
  }
}
