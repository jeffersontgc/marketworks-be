import { Test, TestingModule } from '@nestjs/testing';
import { BookingsResolver } from '../resolvers/bookings.resolver';
import { BookingsService } from '../services/bookings.service';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { BookingStatus } from '../../utils/enums';
import { CreateBookingInput } from '../dto/create-booking.input';
import { UpdateBookingInput } from '../dto/update-booking.input';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';
import { CreateReviewInput } from '../dto/create-review.input';
import { CreateUserReportInput } from '../dto/create-user-report.input';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

describe('BookingsResolver', () => {
  let resolver: BookingsResolver;
  let service: BookingsService;

  const mockBookingsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    createReview: jest.fn(),
    createReport: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsResolver,
        { provide: BookingsService, useValue: mockBookingsService },
      ],
    })
      // El guard Pro exige DataSource; aquí solo se prueba el resolver.
      .overrideGuard(ProSubscriptionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<BookingsResolver>(BookingsResolver);
    service = module.get<BookingsService>(BookingsService);
  });

  describe('Query: bookings', () => {
    it('debe llamar a service.findAll con los argumentos correctos', async () => {
      const args: FetchBookingsArgs = {
        page: 1,
        take: 10,
        status: BookingStatus.PENDING,
      };
      const expectedResponse = {
        data: [],
        total: 0,
        currentPage: 1,
        prevPage: null,
        nextPage: null,
        lastPage: 0,
      };
      mockBookingsService.findAll.mockResolvedValue(expectedResponse);

      const result = await resolver.findAll(args);

      expect(service.findAll).toHaveBeenCalledWith(args);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Query: booking', () => {
    it('debe llamar a service.findOne con el uuid correcto', async () => {
      const mockBooking = { uuid: 'booking-uuid-123', id: 1 };
      mockBookingsService.findOne.mockResolvedValue(mockBooking);

      const result = await resolver.findOne('booking-uuid-123');

      expect(service.findOne).toHaveBeenCalledWith('booking-uuid-123');
      expect(result).toEqual(mockBooking);
    });
  });

  describe('Mutation: createBooking', () => {
    it('debe llamar a service.create con el input correcto', async () => {
      const input: CreateBookingInput = {
        clientUuid: 'client-uuid',
        professionalUuid: 'pro-uuid',
        serviceUuid: 'service-uuid',
        scheduledDate: new Date(),
        totalPrice: 100.5,
        address: 'Managua, Nicaragua',
      };
      const expectedResponse = { status: 'ok', uuid: 'booking-uuid-123' };
      mockBookingsService.create.mockResolvedValue(expectedResponse);

      const result = await resolver.createBooking(input);

      expect(service.create).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: updateBooking', () => {
    it('debe llamar a service.update con el input correcto', async () => {
      const input: UpdateBookingInput = {
        uuid: 'booking-uuid-123',
        status: BookingStatus.ACCEPTED,
      };
      const expectedResponse = { status: 'ok', uuid: 'booking-uuid-123' };
      mockBookingsService.update.mockResolvedValue(expectedResponse);

      const result = await resolver.updateBooking(input);

      expect(service.update).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: removeBooking', () => {
    it('debe llamar a service.remove con el uuid correcto', async () => {
      const expectedResponse = { status: 'ok', uuid: 'booking-uuid-123' };
      mockBookingsService.remove.mockResolvedValue(expectedResponse);

      const result = await resolver.removeBooking('booking-uuid-123');

      expect(service.remove).toHaveBeenCalledWith('booking-uuid-123');
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: createReview', () => {
    it('debe llamar a service.createReview con el input correcto', async () => {
      const input: CreateReviewInput = {
        bookingUuid: 'booking-uuid-123',
        clientUuid: 'client-uuid',
        professionalUuid: 'pro-uuid',
        rating: 5,
        comment: 'Excelente profesional',
      };
      const expectedResponse = { status: 'ok', uuid: 'review-uuid-123' };
      mockBookingsService.createReview.mockResolvedValue(expectedResponse);

      const result = await resolver.createReview(input);

      expect(service.createReview).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('Mutation: createUserReport', () => {
    it('debe llamar a service.createReport con el input correcto', async () => {
      const input: CreateUserReportInput = {
        reporterUuid: 'reporter-uuid',
        reportedUuid: 'reported-uuid',
        bookingUuid: 'booking-uuid',
        reason: 'no-show',
        comment: 'No vino a la cita',
      } as any;
      const expectedResponse = { status: 'ok', uuid: 'report-uuid-123' };
      mockBookingsService.createReport.mockResolvedValue(expectedResponse);

      const result = await resolver.createUserReport(input);

      expect(service.createReport).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedResponse);
    });
  });
});
