import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Work } from './entities/work.entity';
import { WorkAttribute } from './entities/work-attribute.entity';
import { WorkAttributeOption } from './entities/work-attribute-option.entity';
import { WorksService } from './services/works.service';
import { WorksResolver } from './resolvers/works.resolver';

@Module({
  imports: [
    TypeOrmModule.forFeature([Work, WorkAttribute, WorkAttributeOption]),
  ],
  providers: [WorksService, WorksResolver],
  exports: [TypeOrmModule, WorksService],
})
export class WorksModule {}
