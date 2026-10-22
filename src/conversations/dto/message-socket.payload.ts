import type { Message } from '../entities/message.entity';
import type { MessageType, OfferStatus } from '../../utils/enums';

/**
 * Forma pública de un mensaje en los eventos de socket. El socket no pasa por
 * los resolvers de GraphQL (ni por @HideField), así que emitir la entidad
 * filtraría el User completo del remitente: hash del password, email,
 * teléfono, coordenadas…
 */
export interface MessageSocketPayload {
  uuid: string;
  type: MessageType;
  messageText: string | null;
  offerAmount: number | null;
  offerCurrency: string | null;
  offerStatus: OfferStatus | null;
  isRead: boolean;
  createdAt: Date;
  sender: {
    uuid: string;
    firstname: string;
    lastname: string;
    pictureProfile: string | null;
  };
  files: { uuid: string; fileUrl: string; fileType: string }[];
}

export const toMessageSocketPayload = (
  message: Message,
): MessageSocketPayload => ({
  uuid: message.uuid,
  type: message.type,
  messageText: message.messageText ?? null,
  offerAmount: message.offerAmount != null ? Number(message.offerAmount) : null,
  offerCurrency: message.offerCurrency ?? null,
  offerStatus: message.offerStatus ?? null,
  isRead: message.isRead,
  createdAt: message.createdAt,
  sender: {
    uuid: message.sender.uuid,
    firstname: message.sender.firstname,
    lastname: message.sender.lastname,
    pictureProfile: message.sender.pictureProfile ?? null,
  },
  files: (message.files ?? []).map((file) => ({
    uuid: file.uuid,
    fileUrl: file.fileUrl,
    fileType: file.fileType,
  })),
});
