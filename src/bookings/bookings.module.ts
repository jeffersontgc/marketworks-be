import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from './entities/booking.entity';
import { Review } from './entities/review.entity';
import { UserReport } from './entities/user-report.entity';
import { BookingsService } from './services/bookings.service';
import { BookingsResolver } from './resolvers/bookings.resolver';
import { UsersModule } from '../users/users.module';
import { ServicesModule } from '../services/services.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Booking, Review, UserReport]),
    UsersModule,
    ServicesModule,
  ],
  providers: [BookingsService, BookingsResolver],
  exports: [TypeOrmModule, BookingsService],
})
export class BookingsModule {}
