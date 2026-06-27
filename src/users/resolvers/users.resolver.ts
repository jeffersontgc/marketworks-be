import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { User } from '../entities/user.entity';
import { UsersService } from '../services/users.service';
import { UsersPaginated } from '../models/users';
import { CreateUserInput } from '../dto/create-user.input';
import { UpdateUserInput } from '../dto/update-user.input';
import { FetchUsersArgs } from '../dto/fetch-users.args';
import { SuccessResponse } from '../../../utils/models/success';

@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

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
