import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Work } from './entities/work.entity';
import { WorksService } from './services/works.service';
import { WorksResolver } from './resolvers/works.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([Work])],
  providers: [WorksService, WorksResolver],
  exports: [TypeOrmModule, WorksService],
})
export class WorksModule {}
