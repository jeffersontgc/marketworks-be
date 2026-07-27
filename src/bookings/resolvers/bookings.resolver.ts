import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { Booking } from '../entities/booking.entity';
import { Review } from '../entities/review.entity';
import { BookingsService } from '../services/bookings.service';
import { BookingsPaginated } from '../models/bookings';
import { ProfessionalDashboardStats } from '../models/professional-dashboard-stats';
import { ProfessionalAdvancedStats } from '../models/professional-advanced-stats';
import { CreateBookingInput } from '../dto/create-booking.input';
import { UpdateBookingInput } from '../dto/update-booking.input';
import { FetchBookingsArgs } from '../dto/fetch-bookings.args';
import { CreateReviewInput } from '../dto/create-review.input';
import { CreateUserReportInput } from '../dto/create-user-report.input';
import { SuccessResponse } from '../../utils/models/success';

@Resolver(() => Booking)
export class BookingsResolver {
  constructor(private readonly bookingsService: BookingsService) {}

  @Query(() => BookingsPaginated, { name: 'bookings' })
  findAll(@Args() args: FetchBookingsArgs) {
    return this.bookingsService.findAll(args);
  }

  @Query(() => Booking, { name: 'booking' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.bookingsService.findOne(uuid);
  }

  /** Agenda del profesional: próximas reservas activas (server-side). */
  @Query(() => [Booking], { name: 'upcomingBookings' })
  upcomingBookings(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.bookingsService.findUpcoming(professionalUuid, take);
  }

  /** Métricas agregadas del dashboard del profesional (server-side). */
  @Query(() => ProfessionalDashboardStats, { name: 'professionalDashboardStats' })
  professionalDashboardStats(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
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
  createBooking(@Args('input') input: CreateBookingInput) {
    return this.bookingsService.create(input);
  }

  @Mutation(() => SuccessResponse)
  updateBooking(@Args('input') input: UpdateBookingInput) {
    return this.bookingsService.update(input);
  }

  @Mutation(() => SuccessResponse)
  removeBooking(@Args('uuid', { type: () => String }) uuid: string) {
    return this.bookingsService.remove(uuid);
  }

  @Mutation(() => SuccessResponse)
  startBookingWithPin(
    @Args('uuid', { type: () => String }) uuid: string,
    @Args('pin', { type: () => String }) pin: string,
  ) {
    return this.bookingsService.startWithPin(uuid, pin);
  }

  @Mutation(() => SuccessResponse)
  createReview(@Args('input') input: CreateReviewInput) {
    return this.bookingsService.createReview(input);
  }

  @Mutation(() => SuccessResponse)
  createUserReport(@Args('input') input: CreateUserReportInput) {
    return this.bookingsService.createReport(input);
  }
}
