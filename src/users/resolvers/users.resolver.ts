import {
  Resolver,
  Query,
  Mutation,
  Args,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { User } from '../entities/user.entity';
import { UsersService } from '../services/users.service';
import { UsersPaginated } from '../models/users';
import { CreateUserInput } from '../dto/create-user.input';
import { UpdateUserInput } from '../dto/update-user.input';
import { FetchUsersArgs } from '../dto/fetch-users.args';
import { SuccessResponse } from '../../utils/models/success';
import { Subscription } from '../../subscriptions/entities/subscription.entity';

@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  // Suscripción del usuario (null si no tiene). Permite a `me` saber si es Pro.
  @ResolveField(() => Subscription, { name: 'subscription', nullable: true })
  subscription(@Parent() user: User) {
    return this.usersService.getSubscriptionForUser(user.id);
  }

  @Query(() => UsersPaginated, { name: 'users' })
  findAll(@Args() args: FetchUsersArgs) {
    return this.usersService.findAll(args);
  }

  @Query(() => User, { name: 'user' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.usersService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  createUser(@Args('input') input: CreateUserInput) {
    return this.usersService.create(input);
  }

  @Mutation(() => SuccessResponse)
  updateUser(@Args('input') input: UpdateUserInput) {
    return this.usersService.update(input);
  }

  @Mutation(() => SuccessResponse)
  removeUser(@Args('uuid', { type: () => String }) uuid: string) {
    return this.usersService.remove(uuid);
  }
}
