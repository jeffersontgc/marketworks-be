import { Resolver, Query, Args } from '@nestjs/graphql';
import { CitiesService } from '../services/cities.service';
import { City } from '../entities/city.entity';

@Resolver(() => City)
export class CitiesResolver {
  constructor(private readonly citiesService: CitiesService) {}

  @Query(() => [City], { name: 'cities' })
  async cities(): Promise<City[]> {
    return this.citiesService.findAll();
  }

  @Query(() => City, { name: 'city', nullable: true })
  async city(@Args('uuid') uuid: string): Promise<City | null> {
    return this.citiesService.findOne(uuid);
  }
}
