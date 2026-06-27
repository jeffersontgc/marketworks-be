import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Municipality } from './entities/municipality.entity';
import { MunicipalitiesService } from './services/municipalities.service';
import { MunicipalitiesResolver } from './resolvers/municipalities.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([Municipality])],
  providers: [MunicipalitiesService, MunicipalitiesResolver],
  exports: [MunicipalitiesService, TypeOrmModule],
})
export class MunicipalitiesModule {}
