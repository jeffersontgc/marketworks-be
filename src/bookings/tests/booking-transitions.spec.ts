import { BookingStatus } from '../../utils/enums';
import {
  BookingParty,
  canTransitionBooking,
  generateStartPin,
} from '../policies/booking-transitions';

describe('booking-transitions', () => {
  describe('cliente', () => {
    it.each([
      BookingStatus.PENDING,
      BookingStatus.ACCEPTED,
      BookingStatus.ON_THE_WAY,
    ])('puede cancelar desde %s', (from) => {
      expect(
        canTransitionBooking(
          BookingParty.CLIENT,
          from,
          BookingStatus.CANCELLED,
        ),
      ).toBe(true);
    });

    it('no puede completar ni aceptar su propia reserva', () => {
      expect(
        canTransitionBooking(
          BookingParty.CLIENT,
          BookingStatus.IN_PROGRESS,
          BookingStatus.COMPLETED,
        ),
      ).toBe(false);
      expect(
        canTransitionBooking(
          BookingParty.CLIENT,
          BookingStatus.PENDING,
          BookingStatus.ACCEPTED,
        ),
      ).toBe(false);
    });

    it('no puede cancelar un trabajo en progreso o terminado', () => {
      expect(
        canTransitionBooking(
          BookingParty.CLIENT,
          BookingStatus.IN_PROGRESS,
          BookingStatus.CANCELLED,
        ),
      ).toBe(false);
      expect(
        canTransitionBooking(
          BookingParty.CLIENT,
          BookingStatus.COMPLETED,
          BookingStatus.CANCELLED,
        ),
      ).toBe(false);
    });
  });

  describe('profesional', () => {
    it('sigue el flujo aceptar → en camino → (PIN) → completar', () => {
      expect(
        canTransitionBooking(
          BookingParty.PROFESSIONAL,
          BookingStatus.PENDING,
          BookingStatus.ACCEPTED,
        ),
      ).toBe(true);
      expect(
        canTransitionBooking(
          BookingParty.PROFESSIONAL,
          BookingStatus.ACCEPTED,
          BookingStatus.ON_THE_WAY,
        ),
      ).toBe(true);
      expect(
        canTransitionBooking(
          BookingParty.PROFESSIONAL,
          BookingStatus.IN_PROGRESS,
          BookingStatus.COMPLETED,
        ),
      ).toBe(true);
    });

    it('no puede saltarse el PIN pasando a IN_PROGRESS', () => {
      expect(
        canTransitionBooking(
          BookingParty.PROFESSIONAL,
          BookingStatus.ON_THE_WAY,
          BookingStatus.IN_PROGRESS,
        ),
      ).toBe(false);
    });

    it('no puede completar sin haber iniciado', () => {
      expect(
        canTransitionBooking(
          BookingParty.PROFESSIONAL,
          BookingStatus.ACCEPTED,
          BookingStatus.COMPLETED,
        ),
      ).toBe(false);
    });
  });

  it('el admin puede cualquier transición', () => {
    expect(
      canTransitionBooking(
        BookingParty.ADMIN,
        BookingStatus.COMPLETED,
        BookingStatus.CANCELLED,
      ),
    ).toBe(true);
  });

  it('genera un PIN de 4 dígitos', () => {
    expect(generateStartPin()).toMatch(/^\d{4}$/);
  });
});
