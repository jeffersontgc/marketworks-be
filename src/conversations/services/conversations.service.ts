import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { MessageFile } from '../entities/message-file.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
import { CreateConversationInput } from '../dto/create-conversation.input';
import { CreateMessageInput } from '../dto/create-message.input';
import { FetchConversationsArgs } from '../dto/fetch-conversations.args';
import { SuccessResponse } from '../../utils/models/success';
import { ContactProfessionalResponse } from '../models/contact-professional.response';
import { generateStartPin } from '../../bookings/policies/booking-transitions';
import {
  MessageType,
  OfferStatus,
  BookingStatus,
  NotificationType,
  ConversationType,
  UserRole,
} from '../../utils/enums';
import { NotificationsService } from '../../notifications/services/notifications.service';

/** Quien opera sobre una conversación (del JWT). */
/** Estados de reserva en los que todavía se puede acordar el precio por oferta. */
const NEGOTIABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
];

/** Cambio de estado de ofertas para avisar por socket a la sala. */
export interface OffersUpdatedEvent {
  conversationUuid: string;
  offers: { uuid: string; offerStatus: OfferStatus }[];
}

export interface ConversationViewer {
  uuid: string;
  role: UserRole | null;
}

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
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(UserAddress)
    private readonly addressRepo: Repository<UserAddress>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Punto único para que un CLIENTE contacte a un profesional desde un
   * servicio. Reutiliza la conversación abierta si ya existe; si no, crea la
   * solicitud (booking PENDING con datos del servicio) + la conversación.
   * Devuelve el uuid de la conversación.
   */
  async contactProfessional(
    clientUuid: string,
    serviceUuid: string,
    scheduledDate?: string,
    addressUuid?: string,
  ): Promise<ContactProfessionalResponse> {
    const service = await this.serviceRepo.findOne({
      where: { uuid: serviceUuid },
      relations: { professional: true },
    });
    if (!service)
      throw new NotFoundException(`Servicio ${serviceUuid} no existe`);
    const professional = service.professional;
    if (!professional)
      throw new NotFoundException('El servicio no tiene profesional asignado');

    const client = await this.userRepo.findOne({ where: { uuid: clientUuid } });
    if (!client) throw new NotFoundException(`Cliente ${clientUuid} no existe`);
    if (client.id === professional.id)
      throw new ForbiddenException('No podés contactarte a vos mismo.');

    // Dedup: conversación abierta con ese profesional por ese servicio.
    const existingConversation = await this.conversationRepo
      .createQueryBuilder('conversation')
      .innerJoin('conversation.booking', 'booking')
      .where('conversation.client_id = :clientId', { clientId: client.id })
      .andWhere('conversation.professional_id = :professionalId', {
        professionalId: professional.id,
      })
      .andWhere('conversation.is_closed = false')
      .andWhere('booking.service_id = :serviceId', { serviceId: service.id })
      .orderBy('conversation.createdAt', 'DESC')
      .getOne();
    if (existingConversation) {
      return {
        status: 'ok',
        uuid: existingConversation.uuid,
        isExistingConversation: true,
      };
    }

    // Dirección elegida por el cliente (obligatoria para ubicar el trabajo).
    let address: string | undefined;
    let latitude: number | undefined;
    let longitude: number | undefined;
    if (addressUuid) {
      const savedAddress = await this.addressRepo.findOne({
        where: { uuid: addressUuid, userId: client.id },
      });
      if (savedAddress) {
        address =
          [savedAddress.label, savedAddress.reference]
            .filter(Boolean)
            .join(' — ') || undefined;
        latitude = savedAddress.latitude;
        longitude = savedAddress.longitude;
      }
    }

    const scheduledAt = scheduledDate ? new Date(scheduledDate) : new Date();

    // Crear solicitud (booking PENDING) con datos del servicio.
    const booking = await this.bookingRepo.save(
      this.bookingRepo.create({
        uuid: uuidv4(),
        client,
        professional,
        service,
        title: service.title,
        description:
          service.description ?? 'Solicitud de contacto del cliente.',
        scheduledAt,
        address,
        latitude,
        longitude,
        // Sin precio base ("A convenir") queda nulo: 0 se mostraría como C$0.
        totalPrice: service.basePrice ?? undefined,
        status: BookingStatus.PENDING,
      }),
    );
    this.eventEmitter.emit('booking.created', { uuid: booking.uuid });

    const conversation = await this.conversationRepo.save(
      this.conversationRepo.create({
        uuid: uuidv4(),
        booking,
        client,
        professional,
      }),
    );
    this.eventEmitter.emit('conversation.created', { uuid: conversation.uuid });
    return {
      status: 'ok',
      uuid: conversation.uuid,
      isExistingConversation: false,
    };
  }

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

    // Usuario consultante (para contar no-leídos que él no envió).
    const viewer = userUuid
      ? await this.userRepo.findOne({ where: { uuid: userUuid } })
      : null;

    // Adjunta último mensaje (preview + fecha) y no-leídos por conversación.
    await Promise.all(
      data.map(async (conv) => {
        const last = await this.messageRepo.findOne({
          where: { conversationId: conv.id },
          order: { createdAt: 'DESC' },
        });
        if (last) {
          conv.lastMessageAt = last.createdAt;
          conv.lastMessagePreview =
            last.type === MessageType.OFFER
              ? '[Oferta]'
              : (last.messageText ?? '[Archivo]');
          conv.lastMessageMine = viewer ? last.senderId === viewer.id : false;
          conv.lastMessageRead = last.isRead;
        }
        conv.unreadCount = viewer
          ? await this.messageRepo
              .createQueryBuilder('m')
              .where('m.conversation_id = :cid', { cid: conv.id })
              .andWhere('m.sender_id != :uid', { uid: viewer.id })
              .andWhere('m.is_read = false')
              .getCount()
          : 0;
      }),
    );

    // Ordena por actividad reciente (último mensaje, o creación si no hay).
    data.sort(
      (a, b) =>
        (b.lastMessageAt ?? b.createdAt).getTime() -
        (a.lastMessageAt ?? a.createdAt).getTime(),
    );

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
        // booking.client: el PIN solo se entrega al cliente de la reserva.
        booking: { client: true, service: true },
        client: true,
        professional: true,
        messages: {
          sender: true,
          files: true,
        },
      },
      // Sin orden explícito Postgres no garantiza el cronológico.
      order: { messages: { createdAt: 'ASC' } },
    });
    if (!conversation)
      throw new NotFoundException(`Conversación ${uuid} no encontrada`);
    return conversation;
  }

  /**
   * ¿Puede `viewer` usar la conversación? Sus participantes (cliente y
   * profesional/agente), un admin, o un agente de soporte si es de SOPORTE
   * (`includeStaff`). Si no, "no existe": no se revela que la conversación existe.
   */
  async assertCanAccess(
    conversationUuid: string,
    viewer: ConversationViewer,
    includeStaff = false,
  ): Promise<void> {
    const conversation = await this.conversationRepo.findOne({
      where: { uuid: conversationUuid },
      relations: { client: true, professional: true },
    });
    if (!conversation || !this.canAccess(conversation, viewer, includeStaff)) {
      throw new NotFoundException(
        `Conversación ${conversationUuid} no encontrada`,
      );
    }
  }

  /** Igual que `assertCanAccess`, partiendo de un mensaje (p. ej. una oferta). */
  async assertCanAccessMessage(
    messageUuid: string,
    viewer: ConversationViewer,
  ): Promise<void> {
    const message = await this.messageRepo.findOne({
      where: { uuid: messageUuid },
      relations: { conversation: { client: true, professional: true } },
    });
    if (!message || !this.canAccess(message.conversation, viewer, false)) {
      throw new NotFoundException(`Mensaje ${messageUuid} no existe`);
    }
  }

  private canAccess(
    conversation: Conversation,
    viewer: ConversationViewer,
    includeStaff: boolean,
  ): boolean {
    if (viewer.role === UserRole.ADMIN) return true;
    const isParticipant =
      conversation.client?.uuid === viewer.uuid ||
      conversation.professional?.uuid === viewer.uuid;
    const isSupportStaff =
      includeStaff &&
      viewer.role === UserRole.SUPPORT &&
      conversation.type === ConversationType.SUPPORT;
    return isParticipant || isSupportStaff;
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
    const {
      conversationUuid,
      senderUuid,
      files,
      messageType,
      content,
      offerAmount,
    } = args;

    // Ruta caliente del chat: solo las columnas que se usan aquí.
    const conversation = await this.conversationRepo.findOne({
      where: { uuid: conversationUuid },
      select: {
        id: true,
        uuid: true,
        isClosed: true,
        clientId: true,
        professionalId: true,
      },
    });
    if (!conversation)
      throw new NotFoundException(`Conversación ${conversationUuid} no existe`);
    if (conversation.isClosed)
      throw new ForbiddenException(
        'Esta conversación está cerrada porque el trabajo finalizó.',
      );

    const sender = await this.userRepo.findOne({
      where: { uuid: senderUuid },
      select: {
        id: true,
        uuid: true,
        firstname: true,
        lastname: true,
        pictureProfile: true,
      },
    });
    if (!sender) throw new NotFoundException(`Emisor ${senderUuid} no existe`);

    const isOffer = messageType === MessageType.OFFER;

    // Si ya hay una oferta aceptada, no se permiten más ofertas.
    if (isOffer) {
      const acceptedCount = await this.messageRepo.count({
        where: {
          conversationId: conversation.id,
          type: MessageType.OFFER,
          offerStatus: OfferStatus.ACCEPTED,
        },
      });
      if (acceptedCount > 0) {
        throw new ForbiddenException(
          'Ya hay una oferta aceptada; no puedes enviar más ofertas.',
        );
      }
    }

    if (isOffer && !(Number(offerAmount) > 0)) {
      throw new BadRequestException(
        'El monto de la oferta debe ser mayor a 0.',
      );
    }

    // Al enviar una nueva oferta, las ofertas previas pendientes pasan a
    // CONTRAOFERTADAS, y se avisa a la sala para que nadie acepte una vieja.
    if (isOffer) {
      const pendingOffers = await this.messageRepo.find({
        where: {
          conversationId: conversation.id,
          type: MessageType.OFFER,
          offerStatus: OfferStatus.PENDING,
        },
        select: { id: true, uuid: true },
      });
      if (pendingOffers.length > 0) {
        await this.messageRepo.update(
          { id: In(pendingOffers.map((offer) => offer.id)) },
          { offerStatus: OfferStatus.COUNTERED },
        );
        this.eventEmitter.emit('conversation.offers.updated', {
          conversationUuid: conversation.uuid,
          offers: pendingOffers.map((offer) => ({
            uuid: offer.uuid,
            offerStatus: OfferStatus.COUNTERED,
          })),
        } satisfies OffersUpdatedEvent);
      }
    }

    const message = this.messageRepo.create({
      uuid: uuidv4(),
      conversationId: conversation.id,
      senderId: sender.id,
      type: messageType,
      messageText: content ?? null,
      offerAmount: isOffer ? offerAmount : null,
      offerStatus: isOffer ? OfferStatus.PENDING : null,
      isRead: false,
    });

    // Un INSERT simple (sin transacción): el RETURNING trae id y fechas, así
    // que no hace falta recargar el mensaje.
    const savedMessage = await this.messageRepo.save(message, {
      transaction: false,
    });

    const savedFiles =
      files && files.length > 0
        ? await this.fileRepo.save(
            files.map((file) =>
              this.fileRepo.create({
                uuid: uuidv4(),
                fileUrl: file.url,
                fileType: file.type,
                messageId: savedMessage.id,
              }),
            ),
          )
        : [];

    const fullMessage = Object.assign(savedMessage, {
      sender,
      files: savedFiles,
    });

    // Notifica al receptor (in-app + push), respetando su preferencia.
    // `id` es bigint → puede hidratarse como string; se compara por String().
    const recipientId =
      String(sender.id) === String(conversation.clientId)
        ? conversation.professionalId
        : conversation.clientId;
    const senderName = `${sender.firstname} ${sender.lastname}`.trim();
    const body = isOffer
      ? `Le envió una oferta de C$${Math.round(Number(offerAmount ?? 0)).toLocaleString('es-NI')}`
      : content?.trim()
        ? content.trim().slice(0, 120)
        : 'Le envió un archivo adjunto.';
    void this.notificationsService
      .notifyUser({
        userId: Number(recipientId),
        type: NotificationType.MESSAGE,
        title: isOffer
          ? `${senderName} le envió una oferta 💰`
          : `Nuevo mensaje de ${senderName}`,
        description: body,
        redirectUuid: conversation.uuid,
        pref: 'allow_messages',
      })
      .catch(() => undefined); // la notificación nunca bloquea el envío

    return fullMessage;
  }

  /** Marca como leídos los mensajes de la conversación que NO envió el usuario. */
  async markConversationAsRead(
    conversationUuid: string,
    userUuid: string,
  ): Promise<SuccessResponse> {
    const conversation = await this.conversationRepo.findOne({
      where: { uuid: conversationUuid },
    });
    if (!conversation)
      throw new NotFoundException(`Conversación ${conversationUuid} no existe`);

    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    await this.messageRepo
      .createQueryBuilder()
      .update(Message)
      .set({ isRead: true })
      .where('conversation_id = :cid', { cid: conversation.id })
      .andWhere('sender_id != :uid', { uid: user.id })
      .andWhere('is_read = false')
      .execute();

    return { status: 'ok', uuid: conversation.uuid };
  }

  /**
   * Acepta o rechaza una oferta. Al aceptar, fija el precio del trabajo
   * (booking.totalPrice) con el monto de la oferta. Solo se responde una
   * oferta PENDIENTE, en un chat abierto y con la reserva todavía negociable.
   */
  async respondToOffer(
    messageUuid: string,
    userUuid: string,
    accept: boolean,
  ): Promise<SuccessResponse> {
    const message = await this.messageRepo.findOne({
      where: { uuid: messageUuid },
      relations: { conversation: { booking: true }, sender: true },
    });
    if (!message)
      throw new NotFoundException(`Mensaje ${messageUuid} no existe`);
    if (message.type !== MessageType.OFFER)
      throw new NotFoundException('El mensaje no es una oferta');

    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    // No puedes responder tu propia oferta.
    if (String(message.sender.id) === String(user.id))
      throw new BadRequestException('No puedes responder tu propia oferta');
    if (message.conversation.isClosed)
      throw new BadRequestException('Esta conversación ya está cerrada.');
    const booking = message.conversation.booking;
    if (booking && !NEGOTIABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new BadRequestException(
        'La reserva ya no admite cambios de precio.',
      );
    }

    // Actualización condicional: si dos respuestas llegan a la vez (o la oferta
    // ya fue contraofertada/respondida), solo una gana y la otra se rechaza.
    const nextStatus = accept ? OfferStatus.ACCEPTED : OfferStatus.REJECTED;
    const result = await this.messageRepo.update(
      { id: message.id, offerStatus: OfferStatus.PENDING },
      { offerStatus: nextStatus },
    );
    if (!result.affected) {
      throw new ConflictException(
        'Esta oferta ya no está vigente (fue respondida o reemplazada).',
      );
    }
    message.offerStatus = nextStatus;
    this.eventEmitter.emit('conversation.offers.updated', {
      conversationUuid: message.conversation.uuid,
      offers: [{ uuid: message.uuid, offerStatus: nextStatus }],
    });

    // Notifica al emisor de la oferta el resultado (in-app + push).
    const responderName = `${user.firstname} ${user.lastname}`.trim();
    const amount =
      message.offerAmount != null
        ? `C$${Math.round(Number(message.offerAmount)).toLocaleString('es-NI')}`
        : 'su oferta';
    void this.notificationsService
      .notifyUser({
        userId: message.sender.id,
        type: NotificationType.MESSAGE,
        title: accept
          ? `${responderName} aceptó su oferta 🤝`
          : `${responderName} rechazó su oferta`,
        description: accept
          ? `Acuerdo por ${amount}. El trabajo quedó agendado.`
          : `Puede enviar una nueva oferta desde el chat.`,
        redirectUuid: message.conversation.uuid,
        pref: 'allow_messages',
      })
      .catch(() => undefined);

    if (accept && booking) {
      if (message.offerAmount != null) {
        booking.totalPrice = message.offerAmount;
      }
      // El acuerdo deja la reserva ACEPTADA (solo si seguía pendiente: un
      // trabajo ya "en camino" no retrocede) y con PIN de inicio listo.
      const wasPending = booking.status === BookingStatus.PENDING;
      if (wasPending) booking.status = BookingStatus.ACCEPTED;
      if (!booking.startPin) booking.startPin = generateStartPin();
      await this.bookingRepo.save(booking);
      if (wasPending) {
        // Notifica al cliente (mismo canal que los demás cambios de estado).
        this.eventEmitter.emit('booking.updated', {
          uuid: booking.uuid,
          status: BookingStatus.ACCEPTED,
        });
      }
    }

    return { status: 'ok', uuid: message.uuid };
  }
}
