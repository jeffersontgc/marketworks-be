import { registerEnumType } from '@nestjs/graphql';

export enum BanStatus {
  ACTIVE = 'ACTIVE',
  TEMPORARY = 'TEMPORARY',
  PERMANENT = 'PERMANENT',
}

export enum BookingStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  ON_THE_WAY = 'ON_THE_WAY',
  IN_PROGRESS = 'IN_PROGRESS',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export enum MessageType {
  TEXT = 'TEXT',
  OFFER = 'OFFER',
}

export enum OfferStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  COUNTERED = 'COUNTERED',
}

export enum NotificationType {
  MESSAGE = 'MESSAGE',
  REVIEW = 'REVIEW',
  SERVICE_NEW = 'SERVICE_NEW',
  BOOKING = 'BOOKING',
  PROMO = 'PROMO',
  /** Avisos del sistema: suscripción, hitos, recordatorios generales. */
  SYSTEM = 'SYSTEM',
}

export enum ReportReason {
  SCAM = 'SCAM',
  NO_SHOW = 'NO_SHOW',
  BAD_BEHAVIOR = 'BAD_BEHAVIOR',
  POOR_WORK = 'POOR_WORK',
  OTHER = 'OTHER',
}

export enum ReportStatus {
  PENDING = 'PENDING',
  INVESTIGATING = 'INVESTIGATING',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export enum SubscriptionStatus {
  INCOMPLETE = 'incomplete',
  INCOMPLETE_EXPIRED = 'incomplete_expired',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELED = 'canceled',
  UNPAID = 'unpaid',
  TRIALING = 'trialing',
}

export enum UserRole {
  ADMIN = 'ADMIN',
  PROFESSIONAL = 'PROFESSIONAL',
  CLIENT = 'CLIENT',
  SUPPORT = 'SUPPORT',
}

export enum VerificationStatus {
  UNVERIFIED = 'UNVERIFIED',
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum WorkAttributeType {
  SINGLE_SELECT = 'SINGLE_SELECT',
  MULTI_SELECT = 'MULTI_SELECT',
  BOOLEAN = 'BOOLEAN',
  NUMBER = 'NUMBER',
  TEXT = 'TEXT',
}

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

/** Qué se visualizó: el perfil de un profesional o el detalle de un servicio. */
export enum ViewType {
  PROFILE = 'PROFILE',
  SERVICE = 'SERVICE',
}

/** Tipo de conversación: de un servicio (booking) o con soporte al cliente. */
export enum ConversationType {
  SERVICE = 'SERVICE',
  SUPPORT = 'SUPPORT',
}

/** Ciclo de vida de un ticket de soporte. */
export enum SupportTicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

/** Categoría del ticket (triage y métricas). */
export enum SupportTicketCategory {
  PAYMENTS = 'PAYMENTS',
  ACCOUNT = 'ACCOUNT',
  BOOKINGS = 'BOOKINGS',
  VERIFICATION = 'VERIFICATION',
  OTHER = 'OTHER',
}

/** Motivo por el que se cancela una reserva (lo ve la contraparte). */
export enum BookingCancellationReason {
  SCHEDULE_CONFLICT = 'SCHEDULE_CONFLICT',
  FOUND_ANOTHER_PROFESSIONAL = 'FOUND_ANOTHER_PROFESSIONAL',
  NO_LONGER_NEEDED = 'NO_LONGER_NEEDED',
  PRICE_DISAGREEMENT = 'PRICE_DISAGREEMENT',
  NO_RESPONSE = 'NO_RESPONSE',
  OTHER = 'OTHER',
}

/** Orden del listado de reservas. */
export enum BookingSort {
  /** Más recientes primero (por fecha de creación). Default histórico. */
  CREATED_DESC = 'CREATED_DESC',
  /** En curso primero; dentro de cada grupo, fecha agendada más reciente. */
  ACTIVE_FIRST = 'ACTIVE_FIRST',
  /** Fecha agendada ascendente (próximas primero). */
  SCHEDULED_ASC = 'SCHEDULED_ASC',
  /** Fecha agendada descendente. */
  SCHEDULED_DESC = 'SCHEDULED_DESC',
}

/** A quién aplica una FAQ de soporte. */
export enum FaqAudience {
  ALL = 'ALL',
  CLIENT = 'CLIENT',
  PROFESSIONAL = 'PROFESSIONAL',
}

// Registrar los enums en el motor GraphQL
registerEnumType(BanStatus, { name: 'BanStatus' });
registerEnumType(BookingStatus, { name: 'BookingStatus' });
registerEnumType(MessageType, { name: 'MessageType' });
registerEnumType(OfferStatus, { name: 'OfferStatus' });
registerEnumType(NotificationType, { name: 'NotificationType' });
registerEnumType(ReportReason, { name: 'ReportReason' });
registerEnumType(ReportStatus, { name: 'ReportStatus' });
registerEnumType(SubscriptionStatus, { name: 'SubscriptionStatus' });
registerEnumType(UserRole, { name: 'UserRole' });
registerEnumType(VerificationStatus, { name: 'VerificationStatus' });
registerEnumType(DayOfWeek, { name: 'DayOfWeek' });
registerEnumType(WorkAttributeType, { name: 'WorkAttributeType' });
registerEnumType(ViewType, { name: 'ViewType' });
registerEnumType(ConversationType, { name: 'ConversationType' });
registerEnumType(SupportTicketStatus, { name: 'SupportTicketStatus' });
registerEnumType(SupportTicketCategory, { name: 'SupportTicketCategory' });
registerEnumType(FaqAudience, { name: 'FaqAudience' });
registerEnumType(BookingCancellationReason, {
  name: 'BookingCancellationReason',
});
registerEnumType(BookingSort, { name: 'BookingSort' });
