import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConversationsService } from '../services/conversations.service';
import { CreateMessageInput } from '../dto/create-message.input';
import { MessageType } from '../../utils/enums';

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

@WebSocketGateway({
  cors: {
    origin: '*', // Permitir todos en desarrollo. En prod heredará los controles de CORS.
  },
  namespace: 'conversations',
})
export class ConversationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly conversationsService: ConversationsService,
  ) {}

  // ─── Conexión & Autenticación ──────────────────────────────────────────────
  async handleConnection(socket: Socket) {
    try {
      const authHeader = socket.handshake.headers.authorization;
      const authToken = socket.handshake.auth?.token;

      let token = authToken;

      // Intentar extraer de cabecera Bearer si no está en handshake auth
      if (!token && authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }

      if (!token) {
        throw new Error('Token no provisto');
      }

      // Validar la firma y expiración del JWT
      const payload = this.jwtService.verify(token);
      
      // Guardar el payload decodificado en la data del socket para uso posterior
      socket.data.user = payload;
      
      console.log(`Socket conectado: ${socket.id} (Usuario UUID: ${payload.sub})`);
    } catch (error) {
      console.log(`Conexión de socket rechazada: ${socket.id}. Motivo: ${error.message}`);
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: Socket) {
    console.log(`Socket desconectado: ${socket.id}`);
  }

  // ─── Suscripción a salas de conversación ───────────────────────────────────
  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ) {
    const userUuid = socket.data.user?.sub;
    const { conversationUuid } = payload;

    if (!conversationUuid) {
      socket.emit('error', 'El UUID de la conversación es requerido');
      return;
    }

    try {
      // Buscar la conversación para verificar pertenencia
      const conversation = await this.conversationsService.findOne(conversationUuid);

      // Validar si el usuario autenticado pertenece a esta conversación
      if (
        conversation.client.uuid !== userUuid &&
        conversation.professional.uuid !== userUuid
      ) {
        socket.emit('error', 'No tienes permiso para unirte a esta conversación');
        return;
      }

      // Unir socket a la sala de Socket.io
      socket.join(conversationUuid);
      console.log(`Socket ${socket.id} se unió a la sala: ${conversationUuid}`);
      
      // Confirmar al cliente la unión exitosa
      socket.emit('joined_conversation', { conversationUuid });
    } catch (error) {
      socket.emit('error', `Error al unirse a la conversación: ${error.message}`);
    }
  }

  // ─── Desuscripción de salas de conversación ────────────────────────────────
  @SubscribeMessage('leave_conversation')
  async handleLeaveConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ) {
    const { conversationUuid } = payload;
    if (conversationUuid) {
      socket.leave(conversationUuid);
      console.log(`Socket ${socket.id} salió de la sala: ${conversationUuid}`);
      socket.emit('left_conversation', { conversationUuid });
    }
  }

  // ─── Lectura: avisa al emisor que sus mensajes fueron leídos ────────────────
  @SubscribeMessage('read_conversation')
  async handleReadConversation(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: JoinLeavePayload,
  ) {
    const userUuid = socket.data.user?.sub;
    const { conversationUuid } = payload;
    if (!conversationUuid) return;
    // Notifica a la sala (el emisor actualiza sus ticks a "leído").
    this.server.to(conversationUuid).emit('messages_read', {
      conversationUuid,
      readerUuid: userUuid,
    });
  }

  // ─── Envío de mensajes en tiempo real ──────────────────────────────────────
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() payload: SendMessagePayload,
  ) {
    const userUuid = socket.data.user?.sub;
    const { conversationUuid, messageType, content, offerAmount, files } = payload;

    if (!conversationUuid) {
      socket.emit('error', 'El UUID de la conversación es requerido');
      return;
    }

    try {
      // Validar que el usuario que intenta enviar el mensaje pertenezca a la conversación
      const conversation = await this.conversationsService.findOne(conversationUuid);
      if (
        conversation.client.uuid !== userUuid &&
        conversation.professional.uuid !== userUuid
      ) {
        socket.emit('error', 'No tienes permiso para enviar mensajes a esta conversación');
        return;
      }

      // Armar el DTO seguro inyectando el UUID del usuario del token
      const input: CreateMessageInput = {
        conversationUuid,
        senderUuid: userUuid, // Inyección segura
        messageType,
        content,
        offerAmount,
        files,
      };

      // Guardar el mensaje en base de datos
      const savedMessage = await this.conversationsService.sendMessage(input);

      // Emitir el mensaje a toda la sala de la conversación en tiempo real
      this.server.to(conversationUuid).emit('new_message', savedMessage);
      
      // Retornar ACK de éxito al emisor
      return { status: 'ok', uuid: savedMessage.uuid };
    } catch (error) {
      socket.emit('error', `Error al enviar el mensaje: ${error.message}`);
    }
  }
}
