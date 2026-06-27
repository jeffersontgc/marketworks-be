import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { MessageFile } from '../entities/message-file.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { User } from '../../users/entities/user.entity';
import { CreateConversationInput } from '../dto/create-conversation.input';
import { CreateMessageInput } from '../dto/create-message.input';
import { FetchConversationsArgs } from '../dto/fetch-conversations.args';
import { SuccessResponse } from '../../utils/models/success';

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(MessageFile)
    private readonly fileRepo: Repository<MessageFile>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(args: FetchConversationsArgs) {
    const { page, take, userUuid } = args;
    const skip = (page - 1) * take;

    const query = this.conversationRepo
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.booking', 'booking')
      .leftJoinAndSelect('conversation.client', 'client')
      .leftJoinAndSelect('conversation.professional', 'professional')
      .orderBy('conversation.createdAt', 'DESC')
      .skip(skip)
      .take(take);

    if (userUuid) {
      query.where('client.uuid = :uuid OR professional.uuid = :uuid', {
        uuid: userUuid,
      });
    }

    const [data, total] = await query.getManyAndCount();
    const lastPage = Math.ceil(total / take);

    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  async findOne(uuid: string): Promise<Conversation> {
    const conversation = await this.conversationRepo.findOne({
      where: { uuid },
      relations: {
        booking: true,
        client: true,
        professional: true,
        messages: {
          sender: true,
          files: true,
        },
      },
    });
    if (!conversation)
      throw new NotFoundException(`Conversación ${uuid} no encontrada`);
    return conversation;
  }

  async create(args: CreateConversationInput): Promise<SuccessResponse> {
    const { bookingUuid, clientUuid, professionalUuid } = args;

    const booking = await this.bookingRepo.findOne({
      where: { uuid: bookingUuid },
    });
    if (!booking)
      throw new NotFoundException(`Booking ${bookingUuid} no existe`);

    const client = await this.userRepo.findOne({ where: { uuid: clientUuid } });
    if (!client) throw new NotFoundException(`Cliente ${clientUuid} no existe`);

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional)
      throw new NotFoundException(`Profesional ${professionalUuid} no existe`);

    const conversation = this.conversationRepo.create({
      uuid: uuidv4(),
      booking,
      client,
      professional,
    });

    const saved = await this.conversationRepo.save(conversation);
    this.eventEmitter.emit('conversation.created', { uuid: saved.uuid });
    return { status: 'ok', uuid: saved.uuid };
  }

  async sendMessage(args: CreateMessageInput): Promise<Message> {
    const { conversationUuid, senderUuid, fileUrls, ...rest } = args;

    const conversation = await this.conversationRepo.findOne({
      where: { uuid: conversationUuid },
    });
    if (!conversation)
      throw new NotFoundException(`Conversación ${conversationUuid} no existe`);

    const sender = await this.userRepo.findOne({ where: { uuid: senderUuid } });
    if (!sender) throw new NotFoundException(`Emisor ${senderUuid} no existe`);

    const message = this.messageRepo.create({
      ...rest,
      uuid: uuidv4(),
      conversation,
      sender,
    });

    const savedMessage = await this.messageRepo.save(message);

    if (fileUrls && fileUrls.length > 0) {
      const files = fileUrls.map((url) =>
        this.fileRepo.create({
          uuid: uuidv4(),
          fileUrl: url,
          message: savedMessage,
        }),
      );
      await this.fileRepo.save(files);
    }

    const fullMessage = await this.messageRepo.findOne({
      where: { id: savedMessage.id },
      relations: {
        sender: true,
        files: true,
      },
    });

    if (!fullMessage) {
      throw new NotFoundException('Error al recuperar el mensaje guardado');
    }

    return fullMessage;
  }
}
