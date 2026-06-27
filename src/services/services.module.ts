import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from './entities/service.entity';
import { ServicesService } from './services/services.service';
import { ServicesResolver } from './resolvers/services.resolver';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service]),
    UsersModule,
  ],
  providers: [ServicesService, ServicesResolver],
  exports: [TypeOrmModule, ServicesService],
})
export class ServicesModule {}
