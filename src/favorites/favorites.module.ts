import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserFavorite } from './entities/user-favorite.entity';
import { User } from '../users/entities/user.entity';
import { Service } from '../services/entities/service.entity';
import { FavoritesService } from './services/favorites.service';
import { FavoritesResolver } from './resolvers/favorites.resolver';

@Module({
  imports: [TypeOrmModule.forFeature([UserFavorite, User, Service])],
  providers: [FavoritesService, FavoritesResolver],
  exports: [TypeOrmModule, FavoritesService],
})
export class FavoritesModule {}
