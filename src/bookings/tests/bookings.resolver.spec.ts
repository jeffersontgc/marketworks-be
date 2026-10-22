import { Test, TestingModule } from '@nestjs/testing';
import { BookingsResolver } from '../resolvers/bookings.resolver';
import { BookingsService } from '../services/bookings.service';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { GqlThrottlerGuard } from '../../auth/guards/gql-throttler.guard';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { BookingStatus, UserRole } from '../../utils/enums';
import { Booking } from '../entities/booking.entity';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';

jest.mock('uuid', () => ({
  v4: () => 'mocked-uuid-12345',
}));

const allowGuard = { canActivate: () => true };

describe('BookingsResolver', () => {
  let resolver: BookingsResolver;

  const clientUser: ValidatedUser = {
    uuid: 'client-uuid',
    email: 'cliente@example.com',
    role: UserRole.CLIENT,
  };
  const actor = { id: 1, uuid: 'client-uuid', isAdmin: false };

  const mockBookingsService = {
    resolveActor: jest.fn(),
    assertSelfOrAdmin: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    countForActor: jest.fn(),
    findUpcoming: jest.fn(),
    getDashboardStats: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    startWithPin: jest.fn(),
    createReview: jest.fn(),
    createReport: jest.fn(),
    canSeeStartPin: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockBookingsService.resolveActor.mockResolvedValue(actor);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsResolver,
        { provide: BookingsService, useValue: mockBookingsService },
      ],
    })
      // Guards reales exigen passport/DataSource/storage; aquí solo se prueba el resolver.
      .overrideGuard(ProSubscriptionGuard)
      .useValue(allowGuard)
      .overrideGuard(GqlAuthGuard)
      .useValue(allowGuard)
      .overrideGuard(GqlThrottlerGuard)
      .useValue(allowGuard)
      .compile();

    resolver = module.get<BookingsResolver>(BookingsResolver);
  });

  it('bookings: resuelve el actor del token y se lo pasa al servicio', async () => {
    const args = { page: 1, take: 10 } as FetchBookingsArgs;
    mockBookingsService.findAll.mockResolvedValue({ data: [], total: 0 });

    await resolver.findAll(args, clientUser);

    expect(mockBookingsService.resolveActor).toHaveBeenCalledWith(clientUser);
    expect(mockBookingsService.findAll).toHaveBeenCalledWith(args, actor);
  });

  it('booking: busca con el actor (el servicio oculta reservas ajenas)', async () => {
    const booking = { uuid: 'booking-uuid' };
    mockBookingsService.findOne.mockResolvedValue(booking);

    const result = await resolver.findOne('booking-uuid', clientUser);

    expect(mockBookingsService.findOne).toHaveBeenCalledWith(
      'booking-uuid',
      actor,
    );
    expect(result).toBe(booking);
  });

  it('myBookingCounts: cuenta como cliente por defecto', async () => {
    mockBookingsService.countForActor.mockResolvedValue({ all: 3 });

    await resolver.myBookingCounts(false, clientUser);

    expect(mockBookingsService.countForActor).toHaveBeenCalledWith(
      actor,
      false,
    );
  });

  it('upcomingBookings: exige que el profesional consultado sea el propio usuario', async () => {
    mockBookingsService.findUpcoming.mockResolvedValue([]);

    await resolver.upcomingBookings('pro-uuid', 5, clientUser);

    expect(mockBookingsService.assertSelfOrAdmin).toHaveBeenCalledWith(
      'pro-uuid',
      actor,
    );
    expect(mockBookingsService.findUpcoming).toHaveBeenCalledWith(
      'pro-uuid',
      5,
    );
  });

  it('updateBooking: delega con el actor del token (ignora actorUuid del input)', async () => {
    const input = {
      uuid: 'booking-uuid',
      status: BookingStatus.CANCELLED,
      actorUuid: 'otro-usuario',
    };
    mockBookingsService.update.mockResolvedValue({ status: 'ok' });

    await resolver.updateBooking(input, clientUser);

    expect(mockBookingsService.update).toHaveBeenCalledWith(input, actor);
  });

  it('startBookingWithPin: delega con el actor', async () => {
    mockBookingsService.startWithPin.mockResolvedValue({ status: 'ok' });

    await resolver.startBookingWithPin('booking-uuid', '1234', clientUser);

    expect(mockBookingsService.startWithPin).toHaveBeenCalledWith(
      'booking-uuid',
      '1234',
      actor,
    );
  });

  describe('startPin (campo)', () => {
    const booking = { startPin: '4821' } as Booking;

    it('lo entrega cuando el servicio autoriza al visitante', () => {
      mockBookingsService.canSeeStartPin.mockReturnValue(true);

      expect(resolver.startPin(booking, { req: { user: clientUser } })).toBe(
        '4821',
      );
    });

    it('devuelve null cuando el visitante no es el cliente', () => {
      mockBookingsService.canSeeStartPin.mockReturnValue(false);

      expect(
        resolver.startPin(booking, { req: { user: clientUser } }),
      ).toBeNull();
    });
  });
});
