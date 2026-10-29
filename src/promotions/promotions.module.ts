import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Service } from '../services/entities/service.entity';
import { User } from '../users/entities/user.entity';
import { PromotionsService } from './services/promotions.service';
import { PromotionsResolver } from './resolvers/promotions.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([Service, User])],
  providers: [PromotionsService, PromotionsResolver],
})
export class PromotionsModule {}
