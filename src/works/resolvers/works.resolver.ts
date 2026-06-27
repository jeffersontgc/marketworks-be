import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { Work } from '../entities/work.entity';
import { WorksService } from '../services/works.service';
import { WorksPaginated } from '../models/works';
import { CreateWorkInput } from '../dto/create-work.input';
import { UpdateWorkInput } from '../dto/update-work.input';
import { FetchWorksArgs } from '../dto/fetch-works.args';
import { SuccessResponse } from '../../../utils/models/success';

@Resolver(() => Work)
export class WorksResolver {
  constructor(private readonly worksService: WorksService) {}

  @Query(() => WorksPaginated, { name: 'works' })
  findAll(@Args() args: FetchWorksArgs) {
    return this.worksService.findAll(args);
  }

  @Query(() => Work, { name: 'work' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.worksService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  createWork(@Args('input') input: CreateWorkInput) {
    return this.worksService.create(input);
  }

  @Mutation(() => SuccessResponse)
  updateWork(@Args('input') input: UpdateWorkInput) {
    return this.worksService.update(input);
  }

  @Mutation(() => SuccessResponse)
  removeWork(@Args('uuid', { type: () => String }) uuid: string) {
    return this.worksService.remove(uuid);
  }
}
