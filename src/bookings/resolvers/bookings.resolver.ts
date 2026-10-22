import {
  Resolver,
  Query,
  Mutation,
  Args,
  Int,
  ResolveField,
  Parent,
  Context,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { GqlThrottlerGuard } from '../../auth/guards/gql-throttler.guard';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { Booking } from '../entities/booking.entity';
import { Review } from '../entities/review.entity';
import { BookingsService } from '../services/bookings.service';
import { BookingsPaginated } from '../models/bookings';
import { BookingCounts } from '../models/booking-counts';
import { ProfessionalDashboardStats } from '../models/professional-dashboard-stats';
import { ProfessionalAdvancedStats } from '../models/professional-advanced-stats';
import { CreateBookingInput } from '../dto/create-booking.input';
import { UpdateBookingInput } from '../dto/update-booking.input';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';
import { CreateReviewInput } from '../dto/create-review.input';
import { CreateUserReportInput } from '../dto/create-user-report.input';
import { SuccessResponse } from '../../utils/models/success';

/**
 * Todas las operaciones de reservas exigen sesión: el actor sale del token y
 * el servicio valida que participe en la reserva. Excepción: `reviews`, que
 * son públicas (se muestran en el perfil del profesional).
 */
@Resolver(() => Booking)
export class BookingsResolver {
  constructor(private readonly bookingsService: BookingsService) {}

  @Query(() => BookingsPaginated, { name: 'bookings' })
  @UseGuards(GqlAuthGuard)
  async findAll(
    @Args() args: FetchBookingsArgs,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.findAll(args, actor);
  }

  @Query(() => Booking, { name: 'booking' })
  @UseGuards(GqlAuthGuard)
  async findOne(
    @Args('uuid', { type: () => String }) uuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.findOne(uuid, actor);
  }

  /** Conteos de "Mis reservas" por filtro (todo el historial del usuario). */
  @Query(() => BookingCounts, { name: 'myBookingCounts' })
  @UseGuards(GqlAuthGuard)
  async myBookingCounts(
    @Args('asProfessional', {
      type: () => Boolean,
      nullable: true,
      defaultValue: false,
    })
    asProfessional: boolean,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.countForActor(actor, asProfessional);
  }

  /** Agenda del profesional: próximas reservas activas (server-side). */
  @Query(() => [Booking], { name: 'upcomingBookings' })
  @UseGuards(GqlAuthGuard)
  async upcomingBookings(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    this.bookingsService.assertSelfOrAdmin(professionalUuid, actor);
    return this.bookingsService.findUpcoming(professionalUuid, take);
  }

  /** Métricas agregadas del dashboard del profesional (server-side). */
  @Query(() => ProfessionalDashboardStats, {
    name: 'professionalDashboardStats',
  })
  @UseGuards(GqlAuthGuard)
  async professionalDashboardStats(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    this.bookingsService.assertSelfOrAdmin(professionalUuid, actor);
    return this.bookingsService.getDashboardStats(professionalUuid);
  }

  /** Estadísticas avanzadas (Pro): calificaciones, recurrencia, por servicio. */
  @Query(() => ProfessionalAdvancedStats, { name: 'professionalAdvancedStats' })
  @UseGuards(GqlAuthGuard, ProSubscriptionGuard)
  professionalAdvancedStats(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.bookingsService.getAdvancedStats(professionalUuid);
  }

  /** Reseñas públicas recibidas por un profesional. */
  @Query(() => [Review], { name: 'reviews' })
  reviews(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 20 })
    take: number,
  ) {
    return this.bookingsService.findReviews(professionalUuid, take);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async createBooking(
    @Args('input') input: CreateBookingInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.create(input, actor);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async updateBooking(
    @Args('input') input: UpdateBookingInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.update(input, actor);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async removeBooking(
    @Args('uuid', { type: () => String }) uuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.remove(uuid, actor);
  }

  /** Limitado como el login: el PIN es corto y no debe poder adivinarse. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, GqlThrottlerGuard)
  @Throttle({ auth: {} })
  async startBookingWithPin(
    @Args('uuid', { type: () => String }) uuid: string,
    @Args('pin', { type: () => String }) pin: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.startWithPin(uuid, pin, actor);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async createReview(
    @Args('input') input: CreateReviewInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.createReview(input, actor);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async createUserReport(
    @Args('input') input: CreateUserReportInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    const actor = await this.bookingsService.resolveActor(user);
    return this.bookingsService.createReport(input, actor);
  }

  /**
   * El PIN solo se entrega al CLIENTE de la reserva: el profesional debe
   * recibirlo en persona. Si la reserva llega por otra query sin sesión (o
   * sin el cliente cargado), se devuelve null.
   */
  @ResolveField(() => String, { name: 'startPin', nullable: true })
  startPin(
    @Parent() booking: Booking,
    @Context() context: { req?: { user?: ValidatedUser } },
  ): string | null {
    const viewer = context.req?.user;
    return this.bookingsService.canSeeStartPin(booking, viewer)
      ? (booking.startPin ?? null)
      : null;
  }
}
