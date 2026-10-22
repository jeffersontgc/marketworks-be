import { Resolver, Query, Mutation, Args, Int } from '@nestjs/graphql';
import { Work } from '../entities/work.entity';
import { WorksService } from '../services/works.service';
import { WorksPaginated } from '../models/works';
import { CreateWorkInput } from '../dto/create-work.input';
import { UpdateWorkInput } from '../dto/update-work.input';
import { FetchWorksArgs } from '../dto/fetch-works.args';
import { SuccessResponse } from '../../utils/models/success';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';

@Resolver(() => Work)
export class WorksResolver {
  constructor(private readonly worksService: WorksService) {}

  @Query(() => WorksPaginated, { name: 'works' })
  findAll(@Args() args: FetchWorksArgs) {
    return this.worksService.findAll(args);
  }

  @Query(() => [Work], { name: 'popularWorks' })
  findPopular(
    @Args('limit', { type: () => Int, nullable: true, defaultValue: 12 })
    limit: number,
  ) {
    return this.worksService.findPopular(limit);
  }

  @Query(() => Work, { name: 'work' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.worksService.findOne(uuid);
  }

  // ─── Catálogo de oficios: solo ADMIN ─────────────────────────────────────────

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  createWork(@Args('input') input: CreateWorkInput) {
    return this.worksService.create(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  updateWork(@Args('input') input: UpdateWorkInput) {
    return this.worksService.update(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  removeWork(@Args('uuid', { type: () => String }) uuid: string) {
    return this.worksService.remove(uuid);
  }
}
