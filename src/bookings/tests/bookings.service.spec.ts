import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

import { BookingActor, BookingsService } from '../services/bookings.service';
import { Booking } from '../entities/booking.entity';
import { Review } from '../entities/review.entity';
import { UserReport } from '../entities/user-report.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import {
  BookingCancellationReason,
  BookingSort,
  BookingStatus,
  ReportReason,
  UserRole,
} from '../../utils/enums';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';

const CLIENT: BookingActor = { id: 1, uuid: 'client-uuid', isAdmin: false };
const PROFESSIONAL: BookingActor = { id: 2, uuid: 'pro-uuid', isAdmin: false };
const STRANGER: BookingActor = {
  id: 99,
  uuid: 'stranger-uuid',
  isAdmin: false,
};
const ADMIN: BookingActor = { id: 50, uuid: 'admin-uuid', isAdmin: true };

/** Reserva como la devuelve TypeORM (los bigint llegan como string). */
const buildBooking = (overrides: Partial<Booking> = {}): Booking =>
  ({
    id: '10',
    uuid: 'booking-uuid',
    clientId: '1',
    professionalId: '2',
    status: BookingStatus.PENDING,
    startPin: null,
    review: null,
    client: {
      id: 1,
      uuid: 'client-uuid',
      firstname: 'María',
      lastname: 'Navarro',
    },
    professional: { id: 2, uuid: 'pro-uuid' },
    ...overrides,
  }) as unknown as Booking;

/** QueryBuilder encadenable que registra los filtros aplicados. */
const createQueryBuilderMock = (ids: string[], total: number) => {
  const builder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(total),
    getRawMany: jest.fn().mockResolvedValue(ids.map((id) => ({ id }))),
  };
  return builder;
};

describe('BookingsService', () => {
  let service: BookingsService;

  const mockBookingRepo = {
    createQueryBuilder: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    query: jest.fn(),
    create: jest.fn((dto: object) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((booking: object) => Promise.resolve(booking)),
    update: jest.fn(),
    softDelete: jest.fn(),
  };
  const mockReviewRepo = {
    create: jest.fn((dto: object) => dto),
    save: jest.fn((review: object) =>
      Promise.resolve({ ...review, uuid: 'review-uuid' }),
    ),
  };
  const mockReportRepo = {
    findOne: jest.fn(),
    create: jest.fn((dto: object) => dto),
    save: jest.fn((report: object) =>
      Promise.resolve({ ...report, uuid: 'report-uuid' }),
    ),
  };
  const mockUserRepo = { findOne: jest.fn() };
  const mockServiceRepo = { findOne: jest.fn() };
  const mockEventEmitter = { emit: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: getRepositoryToken(Booking), useValue: mockBookingRepo },
        { provide: getRepositoryToken(Review), useValue: mockReviewRepo },
        { provide: getRepositoryToken(UserReport), useValue: mockReportRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(Service), useValue: mockServiceRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  describe('resolveActor', () => {
    it('construye el actor con el id interno y marca al admin', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: '50', uuid: 'admin-uuid' });

      const actor = await service.resolveActor({
        uuid: 'admin-uuid',
        role: UserRole.ADMIN,
      });

      expect(actor).toEqual({ id: 50, uuid: 'admin-uuid', isAdmin: true });
    });

    it('rechaza un token de un usuario que ya no existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);

      await expect(
        service.resolveActor({ uuid: 'ghost', role: UserRole.CLIENT }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findAll', () => {
    const baseArgs = {
      page: 1,
      take: 10,
      sort: BookingSort.CREATED_DESC,
    } as FetchBookingsArgs;

    it('no deja listar las reservas de otro usuario', async () => {
      await expect(
        service.findAll({ ...baseArgs, clientUuid: 'client-uuid' }, STRANGER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('sin filtro, un no-admin solo ve las reservas donde participa', async () => {
      const builder = createQueryBuilderMock([], 0);
      mockBookingRepo.createQueryBuilder.mockReturnValue(builder);

      await service.findAll(baseArgs, CLIENT);

      expect(builder.andWhere).toHaveBeenCalledWith(
        '(booking.client_id = :actorId OR booking.professional_id = :actorId)',
        { actorId: CLIENT.id },
      );
    });

    it('pagina en el servidor, combina estados y devuelve la página en el orden calculado', async () => {
      const builder = createQueryBuilderMock(['12', '11'], 25);
      mockBookingRepo.createQueryBuilder.mockReturnValue(builder);
      // `In(ids)` no respeta el orden: el servicio debe reordenar.
      mockBookingRepo.find.mockResolvedValue([{ id: '11' }, { id: '12' }]);

      const result = await service.findAll(
        {
          ...baseArgs,
          page: 2,
          clientUuid: 'client-uuid',
          statuses: [BookingStatus.PENDING, BookingStatus.ACCEPTED],
          sort: BookingSort.ACTIVE_FIRST,
        },
        CLIENT,
      );

      expect(builder.andWhere).toHaveBeenCalledWith(
        'booking.status IN (:...statusFilter)',
        { statusFilter: [BookingStatus.PENDING, BookingStatus.ACCEPTED] },
      );
      expect(builder.offset).toHaveBeenCalledWith(10);
      expect(builder.limit).toHaveBeenCalledWith(10);
      expect(builder.orderBy).toHaveBeenCalledWith('active_rank', 'ASC');
      expect(result.data).toEqual([{ id: '12' }, { id: '11' }]);
      expect(result).toEqual(
        expect.objectContaining({
          total: 25,
          currentPage: 2,
          nextPage: 3,
          lastPage: 3,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('devuelve la reserva a quien participa', async () => {
      const booking = buildBooking();
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await expect(service.findOne('booking-uuid', CLIENT)).resolves.toBe(
        booking,
      );
      await expect(service.findOne('booking-uuid', PROFESSIONAL)).resolves.toBe(
        booking,
      );
    });

    it('responde "no encontrado" a un tercero (no revela que existe)', async () => {
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await expect(service.findOne('booking-uuid', STRANGER)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('el cliente cancela con motivo: guarda quién, cuándo y por qué, y lo notifica', async () => {
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await service.update(
        {
          uuid: 'booking-uuid',
          status: BookingStatus.CANCELLED,
          cancellationReason: BookingCancellationReason.SCHEDULE_CONFLICT,
          cancellationNote: '  Me surgió un viaje  ',
        },
        CLIENT,
      );

      expect(mockBookingRepo.update).toHaveBeenCalledWith(
        { id: '10' },
        expect.objectContaining({
          status: BookingStatus.CANCELLED,
          cancelledById: CLIENT.id,
          cancellationReason: BookingCancellationReason.SCHEDULE_CONFLICT,
          cancellationNote: 'Me surgió un viaje',
          cancelledAt: expect.any(Date),
        }),
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('booking.updated', {
        uuid: 'booking-uuid',
        status: BookingStatus.CANCELLED,
        actorUuid: CLIENT.uuid,
        cancellationReason: BookingCancellationReason.SCHEDULE_CONFLICT,
      });
    });

    it('el cliente NO puede marcar su reserva como completada', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.IN_PROGRESS }),
      );

      await expect(
        service.update(
          { uuid: 'booking-uuid', status: BookingStatus.COMPLETED },
          CLIENT,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(mockBookingRepo.update).not.toHaveBeenCalled();
    });

    it('un no-admin no puede cambiar el precio ni la fecha', async () => {
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await expect(
        service.update({ uuid: 'booking-uuid', totalPrice: 1 }, CLIENT),
      ).rejects.toThrow(ForbiddenException);
    });

    it('un tercero no puede tocar la reserva', async () => {
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await expect(
        service.update(
          { uuid: 'booking-uuid', status: BookingStatus.CANCELLED },
          STRANGER,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('aceptar desde el botón genera el PIN de inicio si no existe', async () => {
      // Regresión: el PIN solo se generaba al aceptar una oferta en el chat.
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await service.update(
        { uuid: 'booking-uuid', status: BookingStatus.ACCEPTED },
        PROFESSIONAL,
      );

      expect(mockBookingRepo.update).toHaveBeenCalledWith(
        { id: '10' },
        expect.objectContaining({
          status: BookingStatus.ACCEPTED,
          startPin: expect.stringMatching(/^\d{4}$/),
        }),
      );
    });

    it('rechaza un motivo de cancelación si no se está cancelando', async () => {
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());

      await expect(
        service.update(
          {
            uuid: 'booking-uuid',
            status: BookingStatus.ACCEPTED,
            cancellationReason: BookingCancellationReason.OTHER,
          },
          PROFESSIONAL,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('no permite pasar a "en camino" con otro trabajo en curso', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.ACCEPTED }),
      );
      mockBookingRepo.count.mockResolvedValue(1);

      await expect(
        service.update(
          { uuid: 'booking-uuid', status: BookingStatus.ON_THE_WAY },
          PROFESSIONAL,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('solo un admin puede eliminar', async () => {
      await expect(service.remove('booking-uuid', CLIENT)).rejects.toThrow(
        ForbiddenException,
      );

      mockBookingRepo.findOne.mockResolvedValue(buildBooking());
      await service.remove('booking-uuid', ADMIN);
      expect(mockBookingRepo.softDelete).toHaveBeenCalledWith({ id: '10' });
    });
  });

  describe('startWithPin', () => {
    it('el cliente no puede iniciar el trabajo aunque conozca el PIN', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.ACCEPTED, startPin: '1234' }),
      );

      await expect(
        service.startWithPin('booking-uuid', '1234', CLIENT),
      ).rejects.toThrow(ForbiddenException);
    });

    it('el profesional inicia con el PIN correcto', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.ON_THE_WAY, startPin: '1234' }),
      );

      await service.startWithPin('booking-uuid', ' 1234 ', PROFESSIONAL);

      expect(mockBookingRepo.update).toHaveBeenCalledWith(
        { id: '10' },
        expect.objectContaining({ status: BookingStatus.IN_PROGRESS }),
      );
    });
  });

  describe('canSeeStartPin', () => {
    const booking = buildBooking({ startPin: '1234' });

    it('solo el cliente de la reserva (o un admin) ve el PIN', () => {
      expect(
        service.canSeeStartPin(booking, {
          uuid: 'client-uuid',
          role: UserRole.CLIENT,
        }),
      ).toBe(true);
      expect(
        service.canSeeStartPin(booking, {
          uuid: 'pro-uuid',
          role: UserRole.PROFESSIONAL,
        }),
      ).toBe(false);
      expect(service.canSeeStartPin(booking, null)).toBe(false);
      expect(
        service.canSeeStartPin(booking, { uuid: 'x', role: UserRole.ADMIN }),
      ).toBe(true);
    });
  });

  describe('createReview', () => {
    const reviewInput = {
      bookingUuid: 'booking-uuid',
      rating: 5,
      comment: ' Excelente ',
    };

    it('el cliente reseña una reserva completada; cliente y profesional salen de la reserva', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.COMPLETED }),
      );

      const result = await service.createReview(
        { ...reviewInput, professionalUuid: 'otro-profesional' },
        CLIENT,
      );

      expect(mockReviewRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          rating: 5,
          comment: 'Excelente',
          client: expect.objectContaining({ uuid: 'client-uuid' }),
          professional: expect.objectContaining({ uuid: 'pro-uuid' }),
        }),
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('review.created', {
        professionalUuid: 'pro-uuid',
        professionalId: 2,
        clientName: 'María Navarro',
        rating: 5,
        bookingUuid: 'booking-uuid',
      });
      expect(result).toEqual({ status: 'ok', uuid: 'review-uuid' });
    });

    it('no se puede reseñar un trabajo que no se completó', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.ACCEPTED }),
      );

      await expect(service.createReview(reviewInput, CLIENT)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('el profesional no puede reseñarse a sí mismo', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({ status: BookingStatus.COMPLETED }),
      );

      await expect(
        service.createReview(reviewInput, PROFESSIONAL),
      ).rejects.toThrow(ForbiddenException);
    });

    it('solo una reseña por reserva', async () => {
      mockBookingRepo.findOne.mockResolvedValue(
        buildBooking({
          status: BookingStatus.COMPLETED,
          review: { id: 1 } as Review,
        }),
      );

      await expect(service.createReview(reviewInput, CLIENT)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('createReport', () => {
    const reportInput = {
      reportedUuid: 'pro-uuid',
      bookingUuid: 'booking-uuid',
      reason: ReportReason.NO_SHOW,
    };

    beforeEach(() => {
      mockUserRepo.findOne
        .mockResolvedValueOnce({ id: 1, uuid: 'client-uuid' })
        .mockResolvedValueOnce({ id: 2, uuid: 'pro-uuid' });
      mockBookingRepo.findOne.mockResolvedValue(buildBooking());
      mockReportRepo.findOne.mockResolvedValue(null);
    });

    it('reporta a la contraparte sin detalles (la columna NOT NULL recibe "")', async () => {
      // Regresión: sin descripción el INSERT fallaba por la columna NOT NULL.
      const result = await service.createReport(reportInput, CLIENT);

      expect(mockReportRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          reason: ReportReason.NO_SHOW,
          description: '',
          reporter: { id: 1, uuid: 'client-uuid' },
        }),
      );
      expect(result).toEqual({ status: 'ok', uuid: 'report-uuid' });
    });

    it('no duplica un reporte que sigue abierto', async () => {
      mockReportRepo.findOne.mockResolvedValue({ id: 7 });

      await expect(service.createReport(reportInput, CLIENT)).rejects.toThrow(
        ConflictException,
      );
    });

    it('no permite reportar a alguien ajeno a la reserva', async () => {
      mockUserRepo.findOne.mockReset();
      mockUserRepo.findOne
        .mockResolvedValueOnce({ id: 1, uuid: 'client-uuid' })
        .mockResolvedValueOnce({ id: 77, uuid: 'tercero-uuid' });

      await expect(
        service.createReport(
          { ...reportInput, reportedUuid: 'tercero-uuid' },
          CLIENT,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
