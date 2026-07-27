import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { ProSubscriptionGuard } from '../../auth/guards/pro-subscription.guard';
import { ViewsService } from '../services/views.service';
import { RegisterViewInput } from '../dto/register-view.input';
import { FetchViewersArgs } from '../dto/fetch-viewers.args';
import { ProfessionalViewSummary } from '../models/view-summary';
import { ViewersPaginated } from '../models/viewers-paginated';
import { SuccessResponse } from '../../utils/models/success';

@Resolver()
export class ViewsResolver {
  constructor(private readonly viewsService: ViewsService) {}

  /** Registra una vista de perfil o de servicio. */
  @Mutation(() => SuccessResponse)
  registerView(@Args('input') input: RegisterViewInput) {
    return this.viewsService.register(input);
  }

  /** Conteos de vistas del profesional (perfil + por servicio). */
  @Query(() => ProfessionalViewSummary, { name: 'professionalViewSummary' })
  professionalViewSummary(
    @Args('professionalUuid', { type: () => String }) professionalUuid: string,
  ) {
    return this.viewsService.getSummary(professionalUuid);
  }

  /** Listado paginado de quién vio (perfil o un servicio). Solo Pro y dueño. */
  @Query(() => ViewersPaginated, { name: 'viewers' })
  @UseGuards(GqlAuthGuard, ProSubscriptionGuard)
  viewers(@Args() args: FetchViewersArgs) {
    return this.viewsService.getViewers(args);
  }
}
