import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

import { BookingsService } from '../services/bookings.service';
import { Booking } from '../entities/booking.entity';
import { Review } from '../entities/review.entity';
import { UserReport } from '../entities/user-report.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { BookingStatus } from '../../utils/enums';
import { CreateBookingInput } from '../dto/create-booking.input';

describe('BookingsService', () => {
  let service: BookingsService;
  let eventEmitter: EventEmitter2;

  const mockBookingRepo = {
    findAndCount: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((booking) => Promise.resolve(booking)),
    update: jest.fn(),
    softDelete: jest.fn(),
  };

  const mockReviewRepo = {
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((review) => Promise.resolve(review)),
  };

  const mockReportRepo = {
    create: jest.fn((dto) => ({ ...dto, uuid: 'mocked-uuid-12345' })),
    save: jest.fn((report) => Promise.resolve(report)),
  };

  const mockUserRepo = {
    findOne: jest.fn(),
  };

  const mockServiceRepo = {
    findOne: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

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
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  describe('findAll', () => {
    it('debe retornar listado paginado correctamente', async () => {
      const mockList = [{ id: 1, title: 'Booking 1' }];
      mockBookingRepo.findAndCount.mockResolvedValue([mockList, 1]);

      const result = await service.findAll({ page: 1, take: 10 });

      expect(mockBookingRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          skip: 0,
          take: 10,
        }),
      );
      expect(result).toEqual({
        data: mockList,
        total: 1,
        currentPage: 1,
        prevPage: null,
        nextPage: null,
        lastPage: 1,
      });
    });

    it('debe filtrar por status, cliente y profesional cuando se proveen', async () => {
      mockBookingRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll({
        page: 1,
        take: 10,
        status: BookingStatus.ACCEPTED,
        clientUuid: 'client-uuid',
        professionalUuid: 'pro-uuid',
      });

      expect(mockBookingRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: BookingStatus.ACCEPTED,
            client: { uuid: 'client-uuid' },
            professional: { uuid: 'pro-uuid' },
          },
        }),
      );
    });
  });

  describe('findOne', () => {
    it('debe encontrar una reserva por UUID', async () => {
      const mockBooking = { uuid: 'booking-uuid', id: 1 };
      mockBookingRepo.findOne.mockResolvedValue(mockBooking);

      const result = await service.findOne('booking-uuid');

      expect(mockBookingRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'booking-uuid' },
        relations: {
          client: true,
          professional: true,
          service: true,
          review: true,
          conversation: true,
        },
      });
      expect(result).toBe(mockBooking);
    });

    it('debe lanzar NotFoundException si no existe', async () => {
      mockBookingRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const createInput: CreateBookingInput = {
      clientUuid: 'client-uuid',
      professionalUuid: 'pro-uuid',
      serviceUuid: 'service-uuid',
      scheduledDate: new Date(),
      totalPrice: 150.5,
      address: 'Calle Falsa 123',
    };

    it('debe crear una reserva exitosamente y emitir booking.created', async () => {
      const client = { id: 1, uuid: 'client-uuid' };
      const professional = { id: 2, uuid: 'pro-uuid' };
      const userSer = { id: 3, uuid: 'service-uuid' };

      mockUserRepo.findOne
        .mockResolvedValueOnce(client)
        .mockResolvedValueOnce(professional);
      mockServiceRepo.findOne.mockResolvedValue(userSer);

      const result = await service.create(createInput);

      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'client-uuid' },
      });
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'pro-uuid' },
      });
      expect(mockServiceRepo.findOne).toHaveBeenCalledWith({
        where: { uuid: 'service-uuid' },
      });
      expect(mockBookingRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduledAt: createInput.scheduledDate,
          totalPrice: createInput.totalPrice,
          client,
          professional,
          service: userSer,
        }),
      );
      expect(mockBookingRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('booking.created', {
        uuid: 'mocked-uuid-12345',
      });
      expect(result).toEqual({ status: 'ok', uuid: 'mocked-uuid-12345' });
    });

    it('debe lanzar NotFoundException si el cliente no existe', async () => {
      mockUserRepo.findOne.mockResolvedValueOnce(null); // No client

      await expect(service.create(createInput)).rejects.toThrow(
        new NotFoundException(`Cliente ${createInput.clientUuid} no existe`),
      );
    });

    it('debe lanzar NotFoundException si el profesional no existe', async () => {
      mockUserRepo.findOne
        .mockResolvedValueOnce({ id: 1 }) // Client ok
        .mockResolvedValueOnce(null); // No professional

      await expect(service.create(createInput)).rejects.toThrow(
        new NotFoundException(
          `Profesional ${createInput.professionalUuid} no existe`,
        ),
      );
    });

    it('debe lanzar NotFoundException si el servicio está provisto pero no existe', async () => {
      mockUserRepo.findOne
        .mockResolvedValueOnce({ id: 1 })
        .mockResolvedValueOnce({ id: 2 });
      mockServiceRepo.findOne.mockResolvedValue(null); // No service

      await expect(service.create(createInput)).rejects.toThrow(
        new NotFoundException(`Servicio ${createInput.serviceUuid} no existe`),
      );
    });
  });

  describe('update', () => {
    it('debe actualizar la reserva y emitir booking.updated', async () => {
      const booking = { id: 10, uuid: 'booking-uuid' };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      const result = await service.update({
        uuid: 'booking-uuid',
        status: BookingStatus.COMPLETED,
      });

      expect(mockBookingRepo.update).toHaveBeenCalledWith(
        { id: 10 },
        { status: BookingStatus.COMPLETED },
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('booking.updated', {
        uuid: 'booking-uuid',
        status: BookingStatus.COMPLETED,
      });
      expect(result).toEqual({ status: 'ok', uuid: 'booking-uuid' });
    });
  });

  describe('remove', () => {
    it('debe eliminar lógicamente la reserva', async () => {
      const booking = { id: 10, uuid: 'booking-uuid' };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      const result = await service.remove('booking-uuid');

      expect(mockBookingRepo.softDelete).toHaveBeenCalledWith({ id: 10 });
      expect(result).toEqual({ status: 'ok', uuid: 'booking-uuid' });
    });
  });

  describe('createReview', () => {
    const reviewInput = {
      bookingUuid: 'booking-uuid',
      clientUuid: 'client-uuid',
      professionalUuid: 'pro-uuid',
      rating: 5,
      comment: 'Excelente servicio',
    };

    it('debe crear una reseña correctamente y emitir review.created', async () => {
      const booking = { id: 10, uuid: 'booking-uuid', review: null };
      const client = {
        id: 1,
        uuid: 'client-uuid',
        firstname: 'María',
        lastname: 'Navarro',
      };
      const professional = { id: 2, uuid: 'pro-uuid' };

      mockBookingRepo.findOne.mockResolvedValue(booking);
      mockUserRepo.findOne
        .mockResolvedValueOnce(client)
        .mockResolvedValueOnce(professional);

      const result = await service.createReview(reviewInput);

      expect(mockReviewRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          booking,
          client,
          professional,
          rating: 5,
          comment: 'Excelente servicio',
        }),
      );
      expect(mockReviewRepo.save).toHaveBeenCalled();
      // Payload enriquecido: alimenta la notificación in-app + push al profesional.
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('review.created', {
        professionalUuid: 'pro-uuid',
        professionalId: 2,
        clientName: 'María Navarro',
        rating: 5,
        bookingUuid: 'booking-uuid',
      });
      expect(result).toEqual({ status: 'ok', uuid: 'mocked-uuid-12345' });
    });

    it('debe lanzar BadRequestException si el booking ya tiene una reseña', async () => {
      const booking = { id: 10, uuid: 'booking-uuid', review: { id: 99 } };
      mockBookingRepo.findOne.mockResolvedValue(booking);

      await expect(service.createReview(reviewInput)).rejects.toThrow(
        new BadRequestException(
          `El booking ${reviewInput.bookingUuid} ya cuenta con una reseña`,
        ),
      );
    });
  });

  describe('createReport', () => {
    const reportInput = {
      reporterUuid: 'reporter-uuid',
      reportedUuid: 'reported-uuid',
      bookingUuid: 'booking-uuid',
      reason: 'comportamiento inadecuado',
    } as any;

    it('debe crear un reporte de usuario y emitir report.created', async () => {
      const reporter = { id: 1, uuid: 'reporter-uuid' };
      const reported = { id: 2, uuid: 'reported-uuid' };
      const booking = { id: 10, uuid: 'booking-uuid' };

      mockUserRepo.findOne
        .mockResolvedValueOnce(reporter)
        .mockResolvedValueOnce(reported);
      mockBookingRepo.findOne.mockResolvedValue(booking);

      const result = await service.createReport(reportInput);

      expect(mockReportRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          reporter,
          reported,
          booking,
        }),
      );
      expect(mockReportRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('report.created', {
        reportedUuid: 'reported-uuid',
        reason: 'comportamiento inadecuado',
        status: undefined,
      });
      expect(result).toEqual({ status: 'ok', uuid: 'mocked-uuid-12345' });
    });
  });
});
