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
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import {
  OwnUserArgs,
  OwnUserArgsGuard,
} from '../../auth/guards/own-user-args.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';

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

  // ─── Escritura: solo el profesional dueño (o un admin) ───────────────────────

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, OwnUserArgsGuard)
  @OwnUserArgs('input.professionalUuid')
  createService(@Args('input') input: CreateServiceInput) {
    return this.servicesService.create(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async updateService(
    @Args('input') input: UpdateServiceInput,
    @CurrentUser() user: ValidatedUser,
  ) {
    await this.servicesService.assertOwnsService(input.uuid, user);
    return this.servicesService.update(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async removeService(
    @Args('uuid', { type: () => String }) uuid: string,
    @CurrentUser() user: ValidatedUser,
  ) {
    await this.servicesService.assertOwnsService(uuid, user);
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
