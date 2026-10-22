import { Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import {
  ConversationsService,
  type MessageCreatedEvent,
  type OffersUpdatedEvent,
} from '../services/conversations.service';
import { CreateMessageInput } from '../dto/create-message.input';
import {
  toMessageSocketPayload,
  type MessageSocketPayload,
} from '../dto/message-socket.payload';
import { MessageType } from '../../utils/enums';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy';
import {
  consumeSocketQuota,
  type RateLimitedSocketEvent,
  type SocketRateWindow,
} from './socket-rate-limit';

interface JoinLeavePayload {
  conversationUuid: string;
}

interface SendMessagePayload {
  conversationUuid: string;
  messageType: MessageType;
  content?: string;
  offerAmount?: number;
  files?: { url: string; type: string }[];
}

/** Lo que el gateway guarda en `socket.data` tras autenticar. */
interface SocketData {
  user?: JwtPayload;
  rateWindows?: Map<RateLimitedSocketEvent, SocketRateWindow>;
  sessionExpiryTimer?: ReturnType<typeof setTimeout>;
}

/** Aviso a la lista de chats de un participante (no hace falta estar en la sala). */
export interface ConversationActivityEvent {
  conversationUuid: string;
  message: MessageSocketPayload;
}

const RATE_LIMIT_MESSAGE = 'Está enviando demasiado rápido. Espere un momento.';

/** Sala personal: recibe la actividad de todas sus conversaciones. */
const userRoomOf = (userUuid: string): string => `user:${userUuid}`;

interface TypingPayload {
  conversationUuid: string;
  isTyping: boolean;
}

/** Respuesta (ack) a los eventos del cliente: éxito o error legible. */
type GatewayAck =
  | { status: 'ok'; uuid?: string }
  | { status: 'error'; message: string };

export interface ConversationUpdatedEvent {
  conversationUuid: string;
  isClosed: boolean;
}

const errorMessageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Error inesperado';

@WebSocketGateway({
  cors: {
    origin: '*', // Permitir todos en desarrollo. En prod heredará los controles de CORS.
  },
  namespace: 'conversations',
})
export class ConversationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ConversationsGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly conversationsService: ConversationsService,
  ) {}

  private userOf(socket: Socket): JwtPayload | undefined {
    return (socket.data as SocketData).user;
  }

  /** `false` si el socket agotó su cupo para ese evento. */
  private hasQuota(socket: Socket, event: RateLimitedSocketEvent): boolean {
    const data = socket.data as SocketData;
    data.rateWindows ??= new Map();
    return consumeSocketQuota(data.rateWindows, event);
  }

  /**
   * El JWT se valida solo al conectar: sin esto, un socket abierto seguiría
   * vivo después de que su token venció. Al vencer se avisa y se corta.
   */
  private scheduleSessionExpiry(socket: Socket, expiresAtSeconds?: number) {
    if (!expiresAtSeconds) return;
    (socket.data as SocketData).sessionExpiryTimer = setTimeout(
      () => {
        socket.emit('session_expired');
        socket.disconnect(true);
      },
      Math.max(0, expiresAtSeconds * 1000 - Date.now()),
    );
  }

  /**
   * Une el socket a la sala si el usuario participa. Liviano: no carga los
   * mensajes (antes se cargaba la conversación entera en cada envío).
   */
  private async ensureJoined(
    socket: Socket,
    conversationUuid: string,
  ): Promise<void> {
    if (socket.rooms.has(conversationUuid)) return;
    const user = this.userOf(socket);
    if (!user) throw new Error('Sesión inválida');
    await this.conversationsService.assertCanAccess(conversationUuid, {
      uuid: user.sub,
      role: user.role,
    });
    await socket.join(conversationUuid);
  }

  // ─── Conexión & Autenticación ──────────────────────────────────────────────
  async handleConnection(socket: Socket) {
    try {
      const authHeader = socket.handshake.headers.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ')
        ? authHeader.split(' ')[1]
        : undefined;
      const token =
        (socket.handshake.auth as { token?: string }).token ?? bearerToken;
      if (!token) throw new Error('Token no provisto');

      // Valida firma y expiración; el payload queda en el socket para después.
      const user = this.jwtService.verify<JwtPayload & { exp?: number }>(token);
      (socket.data as SocketData).user = user;
      this.scheduleSessionExpiry(socket, user.exp);
      await socket.join(userRoomOf(user.sub));
    } catch (error) {
      this.logger.warn(
        `Conexión rechazada ${socket.id}: ${errorMessageOf(error)}`,
      );
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: Socket) {
    clearTimeout((socket.data as SocketData).sessionExpiryTimer);
    this.logger.debug(`Socket desconectado: ${socket.id}`);
  }

  // ─── Suscripción a salas de conversación ───────────────────────────────────
  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ): Promise<GatewayAck> {
    const conversationUuid = payload?.conversationUuid;
    if (!conversationUuid) {
      socket.emit('error', 'El UUID de la conversación es requerido');
      return {
        status: 'error',
        message: 'El UUID de la conversación es requerido',
      };
    }
    if (!this.hasQuota(socket, 'join_conversation')) {
      return { status: 'error', message: RATE_LIMIT_MESSAGE };
    }
    try {
      await this.ensureJoined(socket, conversationUuid);
      socket.emit('joined_conversation', { conversationUuid });
      return { status: 'ok' };
    } catch (error) {
      const message = `No se pudo unir a la conversación: ${errorMessageOf(error)}`;
      socket.emit('error', message);
      return { status: 'error', message };
    }
  }

  @SubscribeMessage('leave_conversation')
  async handleLeaveConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ) {
    const conversationUuid = payload?.conversationUuid;
    if (!conversationUuid) return;
    await socket.leave(conversationUuid);
    socket.emit('left_conversation', { conversationUuid });
  }

  // ─── Lectura: avisa al emisor que sus mensajes fueron leídos ────────────────
  @SubscribeMessage('read_conversation')
  handleReadConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ) {
    const conversationUuid = payload?.conversationUuid;
    // Solo quien está en la sala (ya validado al unirse) puede marcar lectura.
    if (!conversationUuid || !socket.rooms.has(conversationUuid)) return;
    if (!this.hasQuota(socket, 'read_conversation')) return;
    this.server.to(conversationUuid).emit('messages_read', {
      conversationUuid,
      readerUuid: this.userOf(socket)?.sub,
      readAt: new Date().toISOString(),
    });
  }

  // ─── "Escribiendo…": se reenvía a la otra parte de la sala ──────────────────
  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: TypingPayload,
  ) {
    const conversationUuid = payload?.conversationUuid;
    if (!conversationUuid || !socket.rooms.has(conversationUuid)) return;
    if (!this.hasQuota(socket, 'typing')) return;
    socket.to(conversationUuid).emit('typing', {
      conversationUuid,
      userUuid: this.userOf(socket)?.sub,
      isTyping: !!payload.isTyping,
    });
  }

  // ─── Envío de mensajes en tiempo real ──────────────────────────────────────
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: SendMessagePayload,
  ): Promise<GatewayAck> {
    const conversationUuid = payload?.conversationUuid;
    const userUuid = this.userOf(socket)?.sub;
    if (!conversationUuid || !userUuid) {
      socket.emit('error', 'El UUID de la conversación es requerido');
      return {
        status: 'error',
        message: 'El UUID de la conversación es requerido',
      };
    }
    if (!this.hasQuota(socket, 'send_message')) {
      return { status: 'error', message: RATE_LIMIT_MESSAGE };
    }

    try {
      await this.ensureJoined(socket, conversationUuid);
      const input: CreateMessageInput = {
        conversationUuid,
        senderUuid: userUuid, // del token, nunca del cliente
        messageType: payload.messageType,
        content: payload.content,
        offerAmount: payload.offerAmount,
        files: payload.files,
      };
      // `new_message` lo emite `handleMessageCreated` (evento de dominio).
      const savedMessage = await this.conversationsService.sendMessage(input);
      return { status: 'ok', uuid: savedMessage.uuid };
    } catch (error) {
      const message = errorMessageOf(error);
      // Compatibilidad: los clientes sin ack escuchan el evento `error`.
      socket.emit('error', `Error al enviar el mensaje: ${message}`);
      return { status: 'error', message };
    }
  }

  // ─── Eventos de dominio → sala ─────────────────────────────────────────────

  /**
   * Mensaje guardado (por socket o por GraphQL): al hilo abierto y a la lista
   * de chats de cada participante. Payload sanitizado: nunca el User completo.
   */
  @OnEvent('conversation.message.created')
  handleMessageCreated(event: MessageCreatedEvent) {
    const message = toMessageSocketPayload(event.message);
    this.server.to(event.conversationUuid).emit('new_message', message);
    this.server
      .to(event.participantUuids.map(userRoomOf))
      .emit('conversation_activity', {
        conversationUuid: event.conversationUuid,
        message,
      } satisfies ConversationActivityEvent);
  }

  /** Oferta aceptada/rechazada/contraofertada: todos ven el estado al instante. */
  @OnEvent('conversation.offers.updated')
  handleOffersUpdated(event: OffersUpdatedEvent) {
    this.server.to(event.conversationUuid).emit('offers_updated', event);
  }

  /** La conversación se cerró (trabajo terminado/cancelado): bloquear el input. */
  @OnEvent('conversation.updated')
  handleConversationUpdated(event: ConversationUpdatedEvent) {
    this.server.to(event.conversationUuid).emit('conversation_updated', event);
  }
}
