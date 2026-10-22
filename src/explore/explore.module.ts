import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { Work } from '../works/entities/work.entity';
import { ExploreService } from './services/explore.service';
import { ExploreResolver } from './resolvers/explore.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([User, Work])],
  providers: [ExploreService, ExploreResolver],
})
export class ExploreModule {}
