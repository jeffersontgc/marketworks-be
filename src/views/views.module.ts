import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ViewRecord } from './entities/view-record.entity';
import { User } from '../users/entities/user.entity';
import { Service } from '../services/entities/service.entity';
import { ViewsService } from './services/views.service';
import { ViewsResolver } from './resolvers/views.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([ViewRecord, User, Service])],
  providers: [ViewsService, ViewsResolver],
  exports: [TypeOrmModule, ViewsService],
})
export class ViewsModule {}
