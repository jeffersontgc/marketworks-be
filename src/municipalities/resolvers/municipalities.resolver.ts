import { Resolver, Query, Args } from '@nestjs/graphql';
import { MunicipalitiesService } from '../services/municipalities.service';
import { Municipality } from '../entities/municipality.entity';

@Resolver(() => Municipality)
export class MunicipalitiesResolver {
  constructor(private readonly municipalitiesService: MunicipalitiesService) {}

  @Query(() => [Municipality], { name: 'municipalities' })
  async municipalities(
    @Args('cityUuid') cityUuid: string,
  ): Promise<Municipality[]> {
    return this.municipalitiesService.findAllByCity(cityUuid);
  }

  @Query(() => Municipality, { name: 'municipality', nullable: true })
  async municipality(@Args('uuid') uuid: string): Promise<Municipality | null> {
    return this.municipalitiesService.findOne(uuid);
  }
}
