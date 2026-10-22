import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In, Not } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { User } from '../entities/user.entity';
import { UserDoc } from '../entities/user-doc.entity';
import { CreateUserInput } from '../dto/create-user.input';
import { UpdateUserInput } from '../dto/update-user.input';
import { UpdateMyProfileInput } from '../dto/update-my-profile.input';
import { CreateUserDocInput } from '../dto/create-user-doc.input';
import { FetchUsersArgs } from '../dto/fetch-users.args';
import { SuccessResponse } from '../../utils/models/success';
import {
  BanStatus,
  SubscriptionStatus,
  UserRole,
  VerificationStatus,
} from '../../utils/enums';
import { City } from '../../cities/entities/city.entity';
import { Municipality } from '../../municipalities/entities/municipality.entity';
import { Work } from '../../works/entities/work.entity';
import { Role } from '../../roles/entities/role.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { Message } from '../../conversations/entities/message.entity';
import { ProfessionalCoverage } from '../entities/professional-coverage.entity';
import { UserAddress } from '../entities/user-address.entity';
import { UserNotificationSetting } from '../entities/user-notification-setting.entity';
import { UpdateNotificationSettingsInput } from '../dto/update-notification-settings.input';
import { CreateUserAddressInput } from '../dto/create-user-address.input';
import { UpdateUserAddressInput } from '../dto/update-user-address.input';
import { CreateCoverageInput } from '../dto/create-coverage.input';
import { UpdateCoverageInput } from '../dto/update-coverage.input';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(City)
    private readonly cityRepo: Repository<City>,
    @InjectRepository(Municipality)
    private readonly municipalityRepo: Repository<Municipality>,
    @InjectRepository(Work)
    private readonly workRepo: Repository<Work>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(UserDoc)
    private readonly userDocRepo: Repository<UserDoc>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(ProfessionalCoverage)
    private readonly coverageRepo: Repository<ProfessionalCoverage>,
    @InjectRepository(UserAddress)
    private readonly addressRepo: Repository<UserAddress>,
    @InjectRepository(UserNotificationSetting)
    private readonly notifSettingRepo: Repository<UserNotificationSetting>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ─── Preferencias de notificación ───────────────────────────────────────────

  /** Preferencias del usuario; si no existen aún, las crea con los defaults. */
  async getNotificationSettings(
    userUuid: string,
  ): Promise<UserNotificationSetting> {
    const user = await this.findOne(userUuid);
    let settings = await this.notifSettingRepo.findOne({
      where: { userId: user.id },
    });
    if (!settings) {
      settings = await this.notifSettingRepo.save(
        this.notifSettingRepo.create({ userId: user.id }),
      );
    }
    return settings;
  }

  /** Actualización parcial de las preferencias (crea la fila si no existe). */
  async updateNotificationSettings(
    userUuid: string,
    input: UpdateNotificationSettingsInput,
  ): Promise<SuccessResponse> {
    const settings = await this.getNotificationSettings(userUuid);
    await this.notifSettingRepo.update({ id: settings.id }, { ...input });
    return { status: 'ok', uuid: settings.uuid };
  }

  // ─── Direcciones del cliente ────────────────────────────────────────────────

  async getMyAddresses(userUuid: string): Promise<UserAddress[]> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return [];
    return this.addressRepo.find({
      where: { userId: user.id },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async createAddress(
    userUuid: string,
    input: CreateUserAddressInput,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    // Si es la primera dirección, marcarla por defecto.
    const count = await this.addressRepo.count({ where: { userId: user.id } });
    const isDefault = input.isDefault || count === 0;
    if (isDefault) {
      await this.addressRepo.update({ userId: user.id }, { isDefault: false });
    }

    const address = this.addressRepo.create({
      uuid: uuidv4(),
      userId: user.id,
      label: input.label,
      reference: input.reference,
      latitude: input.latitude,
      longitude: input.longitude,
      isDefault,
    });
    const saved = await this.addressRepo.save(address);
    return { status: 'ok', uuid: saved.uuid };
  }

  async updateAddress(
    userUuid: string,
    input: UpdateUserAddressInput,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    const { uuid, ...rest } = input;
    const address = await this.addressRepo.findOne({
      where: { uuid, userId: user.id },
    });
    if (!address) throw new NotFoundException(`Dirección ${uuid} no existe`);

    if (rest.isDefault) {
      await this.addressRepo.update({ userId: user.id }, { isDefault: false });
    }
    await this.addressRepo.update({ id: address.id }, rest);
    return { status: 'ok', uuid };
  }

  async removeAddress(
    userUuid: string,
    uuid: string,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);
    const address = await this.addressRepo.findOne({
      where: { uuid, userId: user.id },
    });
    if (!address) throw new NotFoundException(`Dirección ${uuid} no existe`);
    await this.addressRepo.softDelete({ id: address.id });
    return { status: 'ok', uuid };
  }

  /** True si el usuario tiene un plan Pro activo (ACTIVE o TRIALING). */
  private async isProUser(userId: number): Promise<boolean> {
    const subscription = await this.getSubscriptionForUser(userId);
    return (
      !!subscription &&
      [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING].includes(
        subscription.status,
      )
    );
  }

  // ─── Cobertura del profesional ──────────────────────────────────────────────

  /** Zonas de cobertura del profesional autenticado. */
  async getMyCoverages(userUuid: string): Promise<ProfessionalCoverage[]> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);
    return this.coverageRepo.find({
      where: { professionalId: user.id },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Crea una zona de cobertura. Plan Free: 1 zona y sin cobertura nacional.
   * Plan Pro: zonas ilimitadas + cobertura nacional.
   */
  async createCoverage(
    userUuid: string,
    input: CreateCoverageInput,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    const isPro = await this.isProUser(user.id);
    if (!isPro) {
      if (input.allCoverage) {
        throw new ForbiddenException(
          'La cobertura nacional es exclusiva del plan Pro.',
        );
      }
      const count = await this.coverageRepo.count({
        where: { professionalId: user.id },
      });
      if (count >= 1) {
        throw new ForbiddenException(
          'El plan Free permite una sola zona de cobertura. Mejora a Pro para agregar más.',
        );
      }
    }

    const coverage = this.coverageRepo.create({
      uuid: uuidv4(),
      professionalId: user.id,
      allCoverage: input.allCoverage ?? false,
      label: input.label,
      latitude: input.latitude,
      longitude: input.longitude,
      radiusKm: input.radiusKm,
    });
    const saved = await this.coverageRepo.save(coverage);
    return { status: 'ok', uuid: saved.uuid };
  }

  /** Actualiza una zona de cobertura (verifica propiedad). */
  async updateCoverage(
    userUuid: string,
    input: UpdateCoverageInput,
  ): Promise<SuccessResponse> {
    const { uuid, ...rest } = input;
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    const coverage = await this.coverageRepo.findOne({ where: { uuid } });
    if (!coverage || coverage.professionalId !== user.id) {
      throw new NotFoundException(`Cobertura ${uuid} no encontrada`);
    }

    if (rest.allCoverage && !(await this.isProUser(user.id))) {
      throw new ForbiddenException(
        'La cobertura nacional es exclusiva del plan Pro.',
      );
    }

    await this.coverageRepo.update({ id: coverage.id }, rest);
    return { status: 'ok', uuid };
  }

  /** Elimina una zona de cobertura (verifica propiedad). */
  async removeCoverage(
    userUuid: string,
    uuid: string,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    const coverage = await this.coverageRepo.findOne({ where: { uuid } });
    if (!coverage || coverage.professionalId !== user.id) {
      throw new NotFoundException(`Cobertura ${uuid} no encontrada`);
    }
    await this.coverageRepo.softDelete({ id: coverage.id });
    return { status: 'ok', uuid };
  }

  /** Cantidad de notificaciones sin leer (resolve-field `User.unreadNotifications`). */
  async getUnreadNotificationsCount(userId: number): Promise<number> {
    return this.notificationRepo.count({
      where: { userId, isRead: false },
    });
  }

  /**
   * ¿`viewerUuid` y el usuario `targetId` comparten alguna reserva (como
   * cliente y profesional)? Habilita ver el teléfono de la contraparte.
   */
  async sharesBooking(viewerUuid: string, targetId: number): Promise<boolean> {
    const rows: unknown[] = await this.userRepo.manager.query(
      `SELECT 1
         FROM bookings b
         JOIN users viewer ON viewer.uuid = $1
        WHERE b."deletedAt" IS NULL
          AND ((b.client_id = viewer.id AND b.professional_id = $2)
            OR (b.professional_id = viewer.id AND b.client_id = $2))
        LIMIT 1`,
      [viewerUuid, targetId],
    );
    return rows.length > 0;
  }

  /**
   * Cantidad de mensajes sin leer en conversaciones del usuario
   * (resolve-field `User.unreadMessages`). Cuenta mensajes no leídos que el
   * usuario NO envió, en conversaciones donde participa.
   */
  async getUnreadMessagesCount(userId: number): Promise<number> {
    return this.messageRepo
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .where('message.is_read = false')
      .andWhere('message.sender_id != :userId', { userId })
      .andWhere(
        '(conversation.client_id = :userId OR conversation.professional_id = :userId)',
        { userId },
      )
      .getCount();
  }

  /**
   * Resumen de reputación del profesional (promedio y cantidad de reseñas),
   * calculado en vivo desde la tabla `reviews`.
   */
  /**
   * Profesionales mejor calificados: ordenados por calificación promedio y luego
   * por cantidad de reseñas. Rellena con profesionales verificados si faltan.
   */
  async findTopRated(limit = 8): Promise<User[]> {
    const relations = { city: true, workType: true, role: true } as const;

    // 1. Ranking por reseñas (solo quienes tienen reseñas son profesionales).
    const rows: { professional_id: string }[] =
      await this.userRepo.manager.query(
        `SELECT professional_id
         FROM reviews WHERE "deletedAt" IS NULL
        GROUP BY professional_id
        ORDER BY AVG(rating) DESC, COUNT(*) DESC
        LIMIT $1`,
        [limit],
      );
    const rankedIds = rows.map((r) => Number(r.professional_id));

    let pros: User[] = [];
    if (rankedIds.length > 0) {
      const found = await this.userRepo.find({
        where: { id: In(rankedIds) },
        relations,
      });
      const byId = new Map(found.map((u) => [String(u.id), u]));
      pros = rankedIds
        .map((id) => byId.get(String(id)))
        .filter((u): u is User => !!u);
    }

    // 2. Rellenar con profesionales (verificados primero) si faltan.
    if (pros.length < limit) {
      const excludeIds = pros.map((p) => p.id);
      const fillers = await this.userRepo.find({
        where: {
          role: { value: UserRole.PROFESSIONAL },
          ...(excludeIds.length ? { id: Not(In(excludeIds)) } : {}),
        },
        relations,
        order: { isVerified: 'DESC', createdAt: 'DESC' },
        take: limit - pros.length,
      });
      pros = [...pros, ...fillers];
    }

    return pros;
  }

  /** ¿El profesional tiene al menos un servicio con promoción vigente (hora del servidor)? */
  async hasActivePromo(userId: number): Promise<boolean> {
    const rows: unknown[] = await this.userRepo.manager.query(
      `SELECT 1 FROM services
        WHERE professional_id = $1
          AND is_active = true AND "deletedAt" IS NULL
          AND promo_enabled = true AND promo_price IS NOT NULL
          AND promo_start_at IS NOT NULL AND promo_end_at IS NOT NULL
          AND now() >= promo_start_at AND now() < promo_end_at
        LIMIT 1`,
      [userId],
    );
    return rows.length > 0;
  }

  async getRatingSummary(
    userId: number,
  ): Promise<{ avgRating: number; reviewsCount: number }> {
    const rows: { avg: number; count: number }[] =
      await this.userRepo.manager.query(
        `SELECT COALESCE(AVG(rating), 0)::float AS avg, COUNT(*)::int AS count
         FROM reviews WHERE professional_id = $1 AND "deletedAt" IS NULL`,
        [userId],
      );
    const summary = rows?.[0] ?? { avg: 0, count: 0 };
    return {
      avgRating: Math.round(Number(summary.avg) * 10) / 10,
      reviewsCount: Number(summary.count),
    };
  }

  /**
   * Última suscripción del usuario (o null si no tiene).
   * Usada por el resolve-field `User.subscription`.
   */
  async getSubscriptionForUser(userId: number): Promise<Subscription | null> {
    return this.subscriptionRepo.findOne({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(args: FetchUsersArgs) {
    const { page, take, search } = args;
    const skip = (page - 1) * take;

    const [data, total] = await this.userRepo.findAndCount({
      where: search
        ? [
            { firstname: ILike(`%${search}%`) },
            { lastname: ILike(`%${search}%`) },
            { email: ILike(`%${search}%`) },
          ]
        : {},
      relations: { workType: true, city: true, municipality: true },
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  async findOne(uuid: string): Promise<User> {
    const user = await this.userRepo.findOne({
      where: { uuid },
      relations: {
        role: true,
        workType: true,
        notificationSettings: true,
        city: true,
        municipality: true,
      },
    });
    if (!user) throw new NotFoundException(`User ${uuid} no encontrado`);
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: { email },
      relations: { city: true, municipality: true, role: true },
    });
  }

  async create(args: CreateUserInput): Promise<SuccessResponse> {
    const {
      password,
      roleValue,
      workTypeUuid,
      cityUuid,
      municipalityUuid,
      ...rest
    } = args;

    const hashedPassword = password
      ? await bcrypt.hash(password, 10)
      : undefined;

    // Resolver el rol por su valor en el enum
    const role = await this.roleRepo.findOne({ where: { value: roleValue } });
    if (!role) {
      throw new NotFoundException(`Rol '${roleValue}' no encontrado`);
    }

    let workType = undefined;
    if (workTypeUuid) {
      workType = await this.workRepo.findOne({ where: { uuid: workTypeUuid } });
    }

    let city = undefined;
    if (cityUuid) {
      city = await this.cityRepo.findOne({ where: { uuid: cityUuid } });
    }

    let municipality = undefined;
    if (municipalityUuid) {
      municipality = await this.municipalityRepo.findOne({
        where: { uuid: municipalityUuid },
      });
    }

    const user = this.userRepo.create({
      ...rest,
      password: hashedPassword,
      uuid: uuidv4(),
      role,
      workType,
      city,
      municipality,
    });
    const saved = await this.userRepo.save(user);
    this.eventEmitter.emit('user.created', { uuid: saved.uuid });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateUserInput): Promise<SuccessResponse> {
    const { uuid, workTypeUuid, cityUuid, municipalityUuid, ...rest } = args;
    const user = await this.findOne(uuid);

    let workType = undefined;
    if (workTypeUuid) {
      workType = await this.workRepo.findOne({ where: { uuid: workTypeUuid } });
    }

    let city = undefined;
    if (cityUuid) {
      city = await this.cityRepo.findOne({ where: { uuid: cityUuid } });
    }

    let municipality = undefined;
    if (municipalityUuid) {
      municipality = await this.municipalityRepo.findOne({
        where: { uuid: municipalityUuid },
      });
    }

    const updateData: any = { ...rest };
    if (workType !== undefined) updateData.workType = workType;
    if (city !== undefined) updateData.city = city;
    if (municipality !== undefined) updateData.municipality = municipality;

    // Si el admin cambia isVerified desde el panel, sincroniza el estado de
    // verificación y notifica al profesional (mismo evento que resolveVerification).
    const verificationChanged =
      rest.isVerified !== undefined && rest.isVerified !== user.isVerified;
    if (verificationChanged) {
      updateData.verificationStatus = rest.isVerified
        ? VerificationStatus.VERIFIED
        : VerificationStatus.REJECTED;
    }

    await this.userRepo.save({
      ...user,
      ...updateData,
    });

    if (verificationChanged) {
      this.eventEmitter.emit('user.verification.resolved', {
        userId: user.id,
        approved: !!rest.isVerified,
      });
    }

    // Emitir evento de ban si el campo banType fue modificado
    if (rest.banType !== undefined) {
      const event =
        rest.banType === BanStatus.ACTIVE ? 'user.unbanned' : 'user.banned';
      this.eventEmitter.emit(event, { userUuid: uuid });
    }

    return { status: 'ok', uuid };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Perfil del usuario autenticado
  // ──────────────────────────────────────────────────────────────────────────

  /** Registra/actualiza el token de Expo Push del usuario (última sesión). */
  async registerPushToken(
    userUuid: string,
    token: string,
  ): Promise<SuccessResponse> {
    const user = await this.findOne(userUuid);
    await this.userRepo.update({ id: user.id }, { expoPushToken: token });
    return { status: 'ok', uuid: user.uuid };
  }

  /** El usuario autenticado edita su propio perfil. */
  async updateMyProfile(
    userUuid: string,
    input: UpdateMyProfileInput,
  ): Promise<SuccessResponse> {
    const {
      workTypeUuid,
      cityUuid,
      municipalityUuid,
      profilePhoto,
      location,
      ...rest
    } = input;
    const user = await this.findOne(userUuid);

    if (location) {
      user.latitude = location.latitude;
      user.longitude = location.longitude;
    }

    if (workTypeUuid !== undefined) {
      user.workType =
        (await this.workRepo.findOne({ where: { uuid: workTypeUuid } })) ??
        undefined;
    }
    if (cityUuid !== undefined) {
      user.city =
        (await this.cityRepo.findOne({ where: { uuid: cityUuid } })) ??
        undefined;
    }
    if (municipalityUuid !== undefined) {
      user.municipality =
        (await this.municipalityRepo.findOne({
          where: { uuid: municipalityUuid },
        })) ?? undefined;
    }
    if (profilePhoto !== undefined) {
      user.pictureProfile = profilePhoto;
    }

    Object.assign(user, rest);
    await this.userRepo.save(user);
    return { status: 'ok', uuid: userUuid };
  }

  /** Documentos del profesional autenticado (query independiente de `me`). */
  async getMyDocuments(userUuid: string): Promise<UserDoc[]> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    return this.userDocRepo.find({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
    });
  }

  /** Registra un documento del profesional. Disponible para todos los planes. */
  async createUserDoc(
    userUuid: string,
    input: CreateUserDocInput,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    const doc = this.userDocRepo.create({
      uuid: uuidv4(),
      userId: user.id,
      documentType: input.documentType,
      fileUrl: input.fileUrl,
    });
    const saved = await this.userDocRepo.save(doc);
    return { status: 'ok', uuid: saved.uuid };
  }

  /** Elimina un documento del profesional autenticado. */
  async removeUserDoc(
    userUuid: string,
    docUuid: string,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    const doc = await this.userDocRepo.findOne({
      where: { uuid: docUuid, userId: user.id },
    });
    if (!doc) throw new NotFoundException(`Documento ${docUuid} no encontrado`);

    await this.userDocRepo.softRemove(doc);
    return { status: 'ok', uuid: docUuid };
  }

  /** El profesional solicita la verificación de su cuenta (queda PENDING). */
  async requestVerification(userUuid: string): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    if (
      user.isVerified ||
      user.verificationStatus === VerificationStatus.VERIFIED
    ) {
      throw new BadRequestException('Tu cuenta ya está verificada.');
    }

    user.verificationStatus = VerificationStatus.PENDING;
    await this.userRepo.save(user);
    return { status: 'ok', uuid: userUuid };
  }

  /**
   * El admin aprueba o rechaza la verificación del profesional. Emite el evento
   * `user.verification.resolved` para notificarle (in-app + push).
   */
  async resolveVerification(
    userUuid: string,
    approve: boolean,
  ): Promise<SuccessResponse> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`User ${userUuid} no encontrado`);

    user.isVerified = approve;
    user.verificationStatus = approve
      ? VerificationStatus.VERIFIED
      : VerificationStatus.REJECTED;
    await this.userRepo.save(user);

    this.eventEmitter.emit('user.verification.resolved', {
      userId: user.id,
      approved: approve,
    });
    return { status: 'ok', uuid: userUuid };
  }

  async findByUuid(uuid: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: {
        uuid,
      },
      relations: {
        role: true,
        city: true,
        municipality: true,
      },
    });
  }

  async remove(uuid: string): Promise<SuccessResponse> {
    const user = await this.findOne(uuid);
    await this.userRepo.softDelete({ id: user.id });
    this.eventEmitter.emit('user.deleted', { uuid });
    return { status: 'ok', uuid };
  }
}
