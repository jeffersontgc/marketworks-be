import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from './entities/service.entity';
import { ServiceSchedule } from './entities/service-schedule.entity';
import { ProfessionalCoverage } from '../users/entities/professional-coverage.entity';
import { ServicesService } from './services/services.service';
import { ServicesResolver } from './resolvers/services.resolver';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service, ServiceSchedule, ProfessionalCoverage]),
    UsersModule,
  ],
  providers: [ServicesService, ServicesResolver],
  exports: [TypeOrmModule, ServicesService],
})
export class ServicesModule {}
