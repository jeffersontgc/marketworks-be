import { BookingCancellationReason, BookingStatus } from '../../utils/enums';

/** Texto del motivo de cancelación para notificaciones (usted). */
export const CANCELLATION_REASON_LABELS: Record<
  BookingCancellationReason,
  string
> = {
  [BookingCancellationReason.SCHEDULE_CONFLICT]: 'No puede en esa fecha',
  [BookingCancellationReason.FOUND_ANOTHER_PROFESSIONAL]:
    'Encontró otro profesional',
  [BookingCancellationReason.NO_LONGER_NEEDED]: 'Ya no necesita el servicio',
  [BookingCancellationReason.PRICE_DISAGREEMENT]:
    'No hubo acuerdo en el precio',
  [BookingCancellationReason.NO_RESPONSE]: 'No hubo respuesta',
  [BookingCancellationReason.OTHER]: 'Otro motivo',
};

/** Papel de quien modifica la reserva respecto a ESA reserva. */
export enum BookingParty {
  CLIENT = 'CLIENT',
  PROFESSIONAL = 'PROFESSIONAL',
  ADMIN = 'ADMIN',
}

/** Estados en curso (cuentan como "activos" para el cliente). */
export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
  BookingStatus.IN_PROGRESS,
];

/** Estados desde los que cualquiera de las partes puede cancelar. */
const CANCELABLE_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
];

/**
 * Transiciones permitidas vía `updateBooking`. `IN_PROGRESS` no aparece: solo
 * se entra validando el PIN (`startBookingWithPin`). El cliente únicamente
 * puede cancelar; el profesional gestiona el avance del trabajo.
 */
const ALLOWED_TRANSITIONS: Record<
  Exclude<BookingParty, BookingParty.ADMIN>,
  Partial<Record<BookingStatus, BookingStatus[]>>
> = {
  [BookingParty.CLIENT]: {
    [BookingStatus.PENDING]: [BookingStatus.CANCELLED],
    [BookingStatus.ACCEPTED]: [BookingStatus.CANCELLED],
    [BookingStatus.ON_THE_WAY]: [BookingStatus.CANCELLED],
  },
  [BookingParty.PROFESSIONAL]: {
    [BookingStatus.PENDING]: [BookingStatus.ACCEPTED, BookingStatus.CANCELLED],
    [BookingStatus.ACCEPTED]: [
      BookingStatus.ON_THE_WAY,
      BookingStatus.CANCELLED,
    ],
    [BookingStatus.ON_THE_WAY]: [BookingStatus.CANCELLED],
    [BookingStatus.IN_PROGRESS]: [BookingStatus.COMPLETED],
  },
};

/** ¿Puede `party` pasar la reserva de `from` a `to`? El admin puede todo. */
export const canTransitionBooking = (
  party: BookingParty,
  from: BookingStatus,
  to: BookingStatus,
): boolean => {
  if (party === BookingParty.ADMIN) return true;
  return ALLOWED_TRANSITIONS[party][from]?.includes(to) ?? false;
};

export const isCancelableStatus = (status: BookingStatus): boolean =>
  CANCELABLE_STATUSES.includes(status);

/** PIN de inicio de 4 dígitos (el cliente se lo dicta al profesional). */
export const generateStartPin = (): string =>
  String(Math.floor(1000 + Math.random() * 9000));
