import {
  Resolver,
  Query,
  Mutation,
  Args,
  Int,
  Float,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { Service } from '../entities/service.entity';
import { ServicesService } from '../services/services.service';
import { ServicesPaginated } from '../models/services';
import { CreateServiceInput } from '../dto/create-service.input';
import { UpdateServiceInput } from '../dto/update-service.input';
import { FetchServicesArgs } from '../dto/fetch-services.args';
import { SuccessResponse } from '../../utils/models/success';

@Resolver(() => Service)
export class ServicesResolver {
  constructor(private readonly servicesService: ServicesService) {}

  @Query(() => ServicesPaginated, { name: 'services' })
  findAll(@Args() args: FetchServicesArgs) {
    return this.servicesService.findAll(args);
  }

  @Query(() => [Service], { name: 'popularServices' })
  findPopular(
    @Args('limit', { type: () => Int, nullable: true, defaultValue: 8 })
    limit: number,
  ) {
    return this.servicesService.findPopular(limit);
  }

  @Query(() => ServicesPaginated, { name: 'promoServices' })
  findPromos(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page: number,
    @Args('take', { type: () => Int, nullable: true, defaultValue: 10 })
    take: number,
  ) {
    return this.servicesService.findPromos(page, take);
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

  // ─── Promoción calculada con hora del SERVIDOR (no confiar en el cliente) ────
  /** ¿La promo está vigente ahora? Habilitada y dentro de [inicio, fin). */
  @ResolveField(() => Boolean, { name: 'promoActive' })
  promoActive(@Parent() s: Service): boolean {
    if (!s.promoEnabled || s.promoPrice == null) return false;
    if (!s.promoStartAt || !s.promoEndAt) return false;
    const now = Date.now();
    return (
      now >= new Date(s.promoStartAt).getTime() &&
      now < new Date(s.promoEndAt).getTime()
    );
  }

  /** Precio vigente: promocional si la promo está activa, si no el base. */
  @ResolveField(() => Float, { name: 'effectivePrice', nullable: true })
  effectivePrice(@Parent() s: Service): number | null {
    return this.promoActive(s)
      ? Number(s.promoPrice)
      : s.basePrice != null
        ? Number(s.basePrice)
        : null;
  }
}
