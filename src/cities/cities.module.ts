import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { City } from './entities/city.entity';
import { CitiesService } from './services/cities.service';
import { CitiesResolver } from './resolvers/cities.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([City])],
  providers: [CitiesService, CitiesResolver],
  exports: [CitiesService, TypeOrmModule],
})
export class CitiesModule {}
