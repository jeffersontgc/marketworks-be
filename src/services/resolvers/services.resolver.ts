import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { Service } from '../entities/service.entity';
import { ServicesService } from '../services/services.service';
import { ServicesPaginated } from '../models/services';
import { CreateServiceInput } from '../dto/create-service.input';
import { UpdateServiceInput } from '../dto/update-service.input';
import { FetchServicesArgs } from '../dto/fetch-services.args';
import { SuccessResponse } from '../../../utils/models/success';

@Resolver(() => Service)
export class ServicesResolver {
  constructor(private readonly servicesService: ServicesService) {}

  @Query(() => ServicesPaginated, { name: 'services' })
  findAll(@Args() args: FetchServicesArgs) {
    return this.servicesService.findAll(args);
  }

  @Query(() => Service, { name: 'service' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.servicesService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  createService(@Args('input') input: CreateServiceInput) {
    return this.servicesService.create(input);
  }

  @Mutation(() => SuccessResponse)
  updateService(@Args('input') input: UpdateServiceInput) {
    return this.servicesService.update(input);
  }

  @Mutation(() => SuccessResponse)
  removeService(@Args('uuid', { type: () => String }) uuid: string) {
    return this.servicesService.remove(uuid);
  }
}
