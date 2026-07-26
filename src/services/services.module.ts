import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from './entities/service.entity';
import { ServiceSchedule } from './entities/service-schedule.entity';
import { ServiceAttributeValue } from './entities/service-attribute-value.entity';
import { ProfessionalCoverage } from '../users/entities/professional-coverage.entity';
import { Work } from '../works/entities/work.entity';
import { WorkAttribute } from '../works/entities/work-attribute.entity';
import { ServicesService } from './services/services.service';
import { ServicesResolver } from './resolvers/services.resolver';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Service,
      ServiceSchedule,
      ServiceAttributeValue,
      ProfessionalCoverage,
      Work,
      WorkAttribute,
    ]),
    UsersModule,
    // Cola 'notifications' para el fan-out a seguidores (promos / servicio nuevo).
    NotificationsModule,
  ],
  providers: [ServicesService, ServicesResolver],
  exports: [TypeOrmModule, ServicesService],
})
export class ServicesModule {}
