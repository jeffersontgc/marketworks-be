import {
  Resolver,
  Query,
  Mutation,
  Args,
  ResolveField,
  Parent,
  Context,
  Int,
  Float,
} from '@nestjs/graphql';
import { GraphQLLoaders } from '../../common/loaders/rating.loader';
import { UseGuards } from '@nestjs/common';
import { User } from '../entities/user.entity';
import { UserDoc } from '../entities/user-doc.entity';
import { UsersService } from '../services/users.service';
import { UsersPaginated } from '../models/users';
import { CreateUserInput } from '../dto/create-user.input';
import { UpdateUserInput } from '../dto/update-user.input';
import { UpdateMyProfileInput } from '../dto/update-my-profile.input';
import { CreateUserDocInput } from '../dto/create-user-doc.input';
import { CreateCoverageInput } from '../dto/create-coverage.input';
import { UpdateCoverageInput } from '../dto/update-coverage.input';
import { ProfessionalCoverage } from '../entities/professional-coverage.entity';
import { UserAddress } from '../entities/user-address.entity';
import { UserNotificationSetting } from '../entities/user-notification-setting.entity';
import { UpdateNotificationSettingsInput } from '../dto/update-notification-settings.input';
import { CreateUserAddressInput } from '../dto/create-user-address.input';
import { UpdateUserAddressInput } from '../dto/update-user-address.input';
import { FetchUsersArgs } from '../dto/fetch-users.args';
import { SuccessResponse } from '../../utils/models/success';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { AdminRoleGuard } from '../../auth/guards/admin-role.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';
import { canSeePrivateUserData } from '../privacy/user-privacy';

/** Contexto GraphQL con el usuario del token (ausente en queries públicas). */
interface ViewerContext {
  req?: { user?: ValidatedUser };
}

@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  // ─── Perfil del usuario autenticado ─────────────────────────────────────────

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  updateMyProfile(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: UpdateMyProfileInput,
  ) {
    return this.usersService.updateMyProfile(user.uuid, input);
  }

  /** Aprueba o rechaza la verificación de un profesional (solo admin). */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  resolveVerification(
    @Args('userUuid', { type: () => String }) userUuid: string,
    @Args('approve', { type: () => Boolean }) approve: boolean,
  ) {
    return this.usersService.resolveVerification(userUuid, approve);
  }

  /** Preferencias de notificación del usuario autenticado. */
  @Query(() => UserNotificationSetting, { name: 'myNotificationSettings' })
  @UseGuards(GqlAuthGuard)
  myNotificationSettings(@CurrentUser() user: ValidatedUser) {
    return this.usersService.getNotificationSettings(user.uuid);
  }

  /** Actualiza (parcialmente) las preferencias de notificación. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  updateMyNotificationSettings(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: UpdateNotificationSettingsInput,
  ) {
    return this.usersService.updateNotificationSettings(user.uuid, input);
  }

  /** Registra/actualiza el token de Expo Push del usuario autenticado. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  registerPushToken(
    @CurrentUser() user: ValidatedUser,
    @Args('token', { type: () => String }) token: string,
  ) {
    return this.usersService.registerPushToken(user.uuid, token);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  createUserDoc(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: CreateUserDocInput,
  ) {
    return this.usersService.createUserDoc(user.uuid, input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  removeUserDoc(
    @CurrentUser() user: ValidatedUser,
    @Args('uuid', { type: () => String }) uuid: string,
  ) {
    return this.usersService.removeUserDoc(user.uuid, uuid);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  requestVerification(@CurrentUser() user: ValidatedUser) {
    return this.usersService.requestVerification(user.uuid);
  }

  @Query(() => [UserDoc], { name: 'myDocuments' })
  @UseGuards(GqlAuthGuard)
  myDocuments(@CurrentUser() user: ValidatedUser) {
    return this.usersService.getMyDocuments(user.uuid);
  }

  // ─── Cobertura del profesional ──────────────────────────────────────────────

  @Query(() => [ProfessionalCoverage], { name: 'myCoverages' })
  @UseGuards(GqlAuthGuard)
  myCoverages(@CurrentUser() user: ValidatedUser) {
    return this.usersService.getMyCoverages(user.uuid);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  createCoverage(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: CreateCoverageInput,
  ) {
    return this.usersService.createCoverage(user.uuid, input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  updateCoverage(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: UpdateCoverageInput,
  ) {
    return this.usersService.updateCoverage(user.uuid, input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  removeCoverage(
    @CurrentUser() user: ValidatedUser,
    @Args('uuid', { type: () => String }) uuid: string,
  ) {
    return this.usersService.removeCoverage(user.uuid, uuid);
  }

  // ─── Direcciones del cliente ────────────────────────────────────────────────

  @Query(() => [UserAddress], { name: 'myAddresses' })
  @UseGuards(GqlAuthGuard)
  myAddresses(@CurrentUser() user: ValidatedUser) {
    return this.usersService.getMyAddresses(user.uuid);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  createAddress(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: CreateUserAddressInput,
  ) {
    return this.usersService.createAddress(user.uuid, input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  updateAddress(
    @CurrentUser() user: ValidatedUser,
    @Args('input') input: UpdateUserAddressInput,
  ) {
    return this.usersService.updateAddress(user.uuid, input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  removeAddress(
    @CurrentUser() user: ValidatedUser,
    @Args('uuid', { type: () => String }) uuid: string,
  ) {
    return this.usersService.removeAddress(user.uuid, uuid);
  }

  // ─── Campos privados (solo el propio usuario o un admin) ─────────────────────
  // Un `User` aparece anidado en queries públicas (reseñas, servicios), así que
  // los datos personales se filtran aquí, a nivel de campo.

  // Suscripción del usuario (null si no tiene). Permite a `me` saber si es Pro.
  @ResolveField(() => Subscription, { name: 'subscription', nullable: true })
  subscription(@Parent() user: User, @Context() context: ViewerContext) {
    if (!canSeePrivateUserData(user, context.req?.user)) return null;
    return this.usersService.getSubscriptionForUser(user.id);
  }

  // Conteo de notificaciones sin leer (valor directo en `me`).
  @ResolveField(() => Int, { name: 'unreadNotifications' })
  unreadNotifications(@Parent() user: User, @Context() context: ViewerContext) {
    if (!canSeePrivateUserData(user, context.req?.user)) return 0;
    return this.usersService.getUnreadNotificationsCount(user.id);
  }

  // Conteo de mensajes sin leer (valor directo en `me`).
  @ResolveField(() => Int, { name: 'unreadMessages' })
  unreadMessages(@Parent() user: User, @Context() context: ViewerContext) {
    if (!canSeePrivateUserData(user, context.req?.user)) return 0;
    return this.usersService.getUnreadMessagesCount(user.id);
  }

  @ResolveField(() => String, { name: 'email', nullable: true })
  email(@Parent() user: User, @Context() context: ViewerContext) {
    return canSeePrivateUserData(user, context.req?.user) ? user.email : null;
  }

  @ResolveField(() => Float, { name: 'latitude', nullable: true })
  latitude(@Parent() user: User, @Context() context: ViewerContext) {
    return canSeePrivateUserData(user, context.req?.user)
      ? (user.latitude ?? null)
      : null;
  }

  @ResolveField(() => Float, { name: 'longitude', nullable: true })
  longitude(@Parent() user: User, @Context() context: ViewerContext) {
    return canSeePrivateUserData(user, context.req?.user)
      ? (user.longitude ?? null)
      : null;
  }

  @ResolveField(() => Date, { name: 'banUntil', nullable: true })
  banUntil(@Parent() user: User, @Context() context: ViewerContext) {
    return canSeePrivateUserData(user, context.req?.user)
      ? (user.banUntil ?? null)
      : null;
  }

  @ResolveField(() => String, { name: 'banReason', nullable: true })
  banReason(@Parent() user: User, @Context() context: ViewerContext) {
    return canSeePrivateUserData(user, context.req?.user)
      ? (user.banReason ?? null)
      : null;
  }

  /** Teléfono: el propio usuario, un admin o quien comparte una reserva con él. */
  @ResolveField(() => String, { name: 'phone', nullable: true })
  async phone(@Parent() user: User, @Context() context: ViewerContext) {
    if (!user.phone) return null;
    const viewer = context.req?.user;
    if (canSeePrivateUserData(user, viewer)) return user.phone;
    if (!viewer) return null;
    return (await this.usersService.sharesBooking(viewer.uuid, user.id))
      ? user.phone
      : null;
  }

  // Calificación promedio del profesional (0 si no tiene reseñas).
  // Usa DataLoader (batch por request) para evitar N+1 al listar usuarios.
  @ResolveField(() => Float, { name: 'rating' })
  async rating(
    @Parent() user: User,
    @Context() ctx: { loaders: GraphQLLoaders },
  ) {
    return (await ctx.loaders.ratingSummary.load(user.id)).avgRating;
  }

  // Cantidad de reseñas recibidas.
  @ResolveField(() => Int, { name: 'reviewsCount' })
  async reviewsCount(
    @Parent() user: User,
    @Context() ctx: { loaders: GraphQLLoaders },
  ) {
    return (await ctx.loaders.ratingSummary.load(user.id)).reviewsCount;
  }

  // ¿El profesional tiene algún servicio con promoción vigente?
  @ResolveField(() => Boolean, { name: 'hasActivePromo' })
  hasActivePromo(@Parent() user: User) {
    return this.usersService.hasActivePromo(user.id);
  }

  @Query(() => [User], { name: 'topRatedProfessionals' })
  findTopRated(
    @Args('limit', { type: () => Int, nullable: true, defaultValue: 8 })
    limit: number,
  ) {
    return this.usersService.findTopRated(limit);
  }

  // ─── Administración (solo ADMIN) ────────────────────────────────────────────

  @Query(() => UsersPaginated, { name: 'users' })
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  findAll(@Args() args: FetchUsersArgs) {
    return this.usersService.findAll(args);
  }

  /** Perfil público (los campos privados los filtra la política de privacidad). */
  @Query(() => User, { name: 'user' })
  findOne(@Args('uuid', { type: () => String }) uuid: string) {
    return this.usersService.findOne(uuid);
  }

  /** Puede asignar cualquier rol (incluido ADMIN): jamás debe ser público. */
  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  createUser(@Args('input') input: CreateUserInput) {
    return this.usersService.create(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  updateUser(@Args('input') input: UpdateUserInput) {
    return this.usersService.update(input);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard, AdminRoleGuard)
  removeUser(@Args('uuid', { type: () => String }) uuid: string) {
    return this.usersService.remove(uuid);
  }
}
