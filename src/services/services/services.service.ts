import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  In,
  Not,
  Between,
  MoreThanOrEqual,
  LessThanOrEqual,
  Raw,
} from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { GraphQLError } from 'graphql';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { Service } from '../entities/service.entity';
import { ServiceSchedule } from '../entities/service-schedule.entity';
import { ServiceAttributeValue } from '../entities/service-attribute-value.entity';
import { ProfessionalCoverage } from '../../users/entities/professional-coverage.entity';
import { User } from '../../users/entities/user.entity';
import { Work } from '../../works/entities/work.entity';
import { WorkAttribute } from '../../works/entities/work-attribute.entity';
import { CreateServiceInput } from '../dto/create-service.input';
import { UpdateServiceInput } from '../dto/update-service.input';
import { ServiceScheduleInput } from '../dto/service-schedule.input';
import { ServiceAttributeValueInput } from '../dto/service-attribute-value.input';
import { FetchServicesArgs } from '../dto/fetch-services.args';
import { SuccessResponse } from '../../utils/models/success';
import { UserRole } from '../../utils/enums';
import {
  countDistinctProfessionals,
  sortActiveSubscribersFirst,
} from './services-ranking.helpers';
import { orderByIds } from '../../utils/order-by-ids';

const SERVICE_RELATIONS = {
  professional: { workType: true, city: true, municipality: true },
  schedules: true,
  coverages: true,
  work: true,
  attributeValues: { attribute: true },
} as const;

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(ServiceSchedule)
    private readonly scheduleRepo: Repository<ServiceSchedule>,
    @InjectRepository(ServiceAttributeValue)
    private readonly attrValueRepo: Repository<ServiceAttributeValue>,
    @InjectRepository(ProfessionalCoverage)
    private readonly coverageRepo: Repository<ProfessionalCoverage>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Work)
    private readonly workRepo: Repository<Work>,
    @InjectRepository(WorkAttribute)
    private readonly workAttrRepo: Repository<WorkAttribute>,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue,
  ) {}

  /**
   * Fija las zonas del servicio exactamente a las indicadas (solo zonas del
   * propio profesional). Lista vacía = sin restricción (toda la cobertura).
   */
  private async setServiceCoverages(
    serviceId: number,
    professionalId: number,
    coverageUuids: string[],
  ): Promise<void> {
    const selectedCoverages = coverageUuids.length
      ? await this.coverageRepo.find({
          where: { uuid: In(coverageUuids), professionalId },
        })
      : [];
    const relation = this.serviceRepo
      .createQueryBuilder()
      .relation(Service, 'coverages')
      .of(serviceId);
    const currentCoverages = await relation.loadMany<ProfessionalCoverage>();
    await relation.addAndRemove(
      selectedCoverages.map((coverage) => coverage.id),
      currentCoverages.map((coverage) => coverage.id),
    );
  }

  /** Reemplaza el horario de un servicio con la lista provista. */
  private async replaceSchedules(
    serviceId: number,
    schedules: ServiceScheduleInput[],
  ): Promise<void> {
    await this.scheduleRepo.delete({ serviceId });
    if (schedules.length === 0) return;
    const rows = schedules.map((schedule) =>
      this.scheduleRepo.create({
        serviceId,
        dayOfWeek: schedule.dayOfWeek,
        enabled: schedule.enabled,
        startTime: schedule.enabled
          ? (schedule.startTime ?? undefined)
          : undefined,
        endTime: schedule.enabled ? (schedule.endTime ?? undefined) : undefined,
      }),
    );
    await this.scheduleRepo.save(rows);
  }

  /**
   * Reemplaza los valores de atributos del servicio. Solo guarda valores no
   * vacíos cuyo `key` exista entre los atributos del oficio (workId).
   */
  private async replaceAttributeValues(
    serviceId: number,
    workId: number | null | undefined,
    attributes: ServiceAttributeValueInput[],
  ): Promise<void> {
    await this.attrValueRepo.delete({ serviceId });
    if (!attributes.length || !workId) return;

    const definitions = await this.workAttrRepo.find({ where: { workId } });
    const definitionsByKey = new Map(
      definitions.map((definition) => [definition.key, definition]),
    );

    const rows: ServiceAttributeValue[] = [];
    for (const attribute of attributes) {
      const definition = definitionsByKey.get(attribute.key);
      if (!definition) continue; // ignora claves desconocidas

      const hasOptions =
        !!attribute.optionValues && attribute.optionValues.length > 0;
      const hasValue =
        hasOptions ||
        (attribute.valueText != null && attribute.valueText !== '') ||
        attribute.valueNumber != null ||
        attribute.valueBool != null;
      if (!hasValue) continue; // todo es opcional: no guardar vacíos

      rows.push(
        this.attrValueRepo.create({
          uuid: uuidv4(),
          serviceId,
          attributeId: definition.id,
          attributeKey: definition.key,
          optionValues: hasOptions ? attribute.optionValues : undefined,
          valueText: attribute.valueText ?? undefined,
          valueNumber: attribute.valueNumber ?? undefined,
          valueBool: attribute.valueBool ?? undefined,
        }),
      );
    }
    if (rows.length) await this.attrValueRepo.save(rows);
  }

  /**
   * IDs de servicios que cumplen TODOS los filtros de atributos (option +
   * numérico + booleano). Un servicio debe tener una fila que satisfaga cada
   * atributo filtrado (AND entre atributos distintos).
   */
  private async serviceIdsMatchingAttributes(
    options: { key: string; values: string[] }[],
    numerics: { key: string; min?: number; max?: number }[],
    booleans: { key: string; value: boolean }[],
  ): Promise<number[]> {
    const conditions: string[] = [];
    const params: Record<string, unknown> = {};
    const keys = new Set<string>();

    options
      .filter((filter) => filter.values && filter.values.length > 0)
      .forEach((filter, i) => {
        conditions.push(
          `(sav.attribute_key = :optionKey${i} AND sav.option_values && (:optionValues${i})::text[])`,
        );
        params[`optionKey${i}`] = filter.key;
        params[`optionValues${i}`] = filter.values;
        keys.add(filter.key);
      });

    numerics
      .filter((filter) => filter.min != null || filter.max != null)
      .forEach((filter, i) => {
        const parts = [`sav.attribute_key = :numericKey${i}`];
        if (filter.min != null) {
          parts.push(`sav.value_number >= :numericMin${i}`);
          params[`numericMin${i}`] = filter.min;
        }
        if (filter.max != null) {
          parts.push(`sav.value_number <= :numericMax${i}`);
          params[`numericMax${i}`] = filter.max;
        }
        conditions.push(`(${parts.join(' AND ')})`);
        params[`numericKey${i}`] = filter.key;
        keys.add(filter.key);
      });

    booleans.forEach((filter, i) => {
      conditions.push(
        `(sav.attribute_key = :booleanKey${i} AND sav.value_bool = :booleanValue${i})`,
      );
      params[`booleanKey${i}`] = filter.key;
      params[`booleanValue${i}`] = filter.value;
      keys.add(filter.key);
    });

    if (conditions.length === 0) return [];

    const matchingServicesQuery = this.attrValueRepo
      .createQueryBuilder('sav')
      .select('sav.service_id', 'service_id')
      .where(conditions.join(' OR '), params)
      .groupBy('sav.service_id')
      .having('COUNT(DISTINCT sav.attribute_key) = :attributeCount', {
        attributeCount: keys.size,
      });

    const rows = await matchingServicesQuery.getRawMany<{
      service_id: string;
    }>();
    return rows.map((row) => Number(row.service_id));
  }

  /**
   * IDs de profesionales que cumplen filtros calculados (calificación promedio
   * mínima e idiomas). Devuelve null si no hay ninguno de esos filtros.
   */
  private async professionalIdsMatching(
    minRating?: number,
    languages?: string[],
  ): Promise<number[] | null> {
    let ratingIds: number[] | null = null;
    let languageIds: number[] | null = null;

    if (minRating != null) {
      const rows: { professional_id: string }[] =
        await this.serviceRepo.manager.query(
          `SELECT professional_id FROM reviews WHERE "deletedAt" IS NULL GROUP BY professional_id HAVING AVG(rating) >= $1`,
          [minRating],
        );
      ratingIds = rows.map((row) => Number(row.professional_id));
    }

    if (languages && languages.length > 0) {
      const rows: { id: string }[] = await this.serviceRepo.manager.query(
        `SELECT id FROM users WHERE languages && $1::text[]`,
        [languages],
      );
      languageIds = rows.map((row) => Number(row.id));
    }

    if (ratingIds != null && languageIds != null) {
      const languageIdSet = new Set(languageIds);
      return ratingIds.filter((id) => languageIdSet.has(id));
    }
    return ratingIds ?? languageIds;
  }

  async findAll(args: FetchServicesArgs) {
    const {
      page,
      take,
      search,
      professionalUuid,
      workUuid,
      attributeFilters,
      numericFilters,
      booleanFilters,
      verifiedOnly,
      bilingual,
      handlesEmergencies,
      languages,
      cityUuid,
      municipalityUuid,
      minRating,
      priceTypes,
      minPrice,
      maxPrice,
      onlyActive,
    } = args;
    const skip = (page - 1) * take;

    const emptyPage = () => ({
      data: [],
      total: 0,
      professionalsTotal: 0,
      currentPage: page,
      prevPage: null,
      nextPage: null,
      lastPage: 0,
    });

    const where: any = {};
    if (search) {
      // Búsqueda por título ignorando diferencias de espaciado: se normaliza
      // (btrim + colapsar espacios repetidos) TANTO la columna como el término
      // dentro del ILIKE, para que "aire   acond" o "aire acond " igual
      // encuentren "aire acondicionado".
      where.title = Raw(
        (col) =>
          `regexp_replace(${col}, '\\s+', ' ', 'g') ILIKE ('%' || regexp_replace(btrim(:search), '\\s+', ' ', 'g') || '%')`,
        { search },
      );
    }
    if (onlyActive) where.isActive = true;

    // Filtros del profesional por igualdad / relación.
    const proWhere: any = {};
    if (professionalUuid) proWhere.uuid = professionalUuid;
    // El oficio (workUuid) filtra por el OFICIO PRINCIPAL del profesional
    // (workType), no por el oficio del servicio.
    if (workUuid) proWhere.workType = { uuid: workUuid };
    if (verifiedOnly) proWhere.isVerified = true;
    if (bilingual) proWhere.isBilingual = true;
    if (handlesEmergencies) proWhere.handlesEmergencies = true;
    if (cityUuid) proWhere.city = { uuid: cityUuid };
    if (municipalityUuid) proWhere.municipality = { uuid: municipalityUuid };
    if (Object.keys(proWhere).length > 0) where.professional = proWhere;

    // Precio.
    if (priceTypes && priceTypes.length > 0) where.priceType = In(priceTypes);
    if (minPrice != null && maxPrice != null)
      where.basePrice = Between(minPrice, maxPrice);
    else if (minPrice != null) where.basePrice = MoreThanOrEqual(minPrice);
    else if (maxPrice != null) where.basePrice = LessThanOrEqual(maxPrice);

    // Filtros por atributos (option / numérico / booleano).
    const opts = attributeFilters ?? [];
    const nums = numericFilters ?? [];
    const bools = booleanFilters ?? [];
    const hasAttrFilters =
      opts.some((f) => f.values && f.values.length > 0) ||
      nums.some((f) => f.min != null || f.max != null) ||
      bools.length > 0;
    if (hasAttrFilters) {
      const ids = await this.serviceIdsMatchingAttributes(opts, nums, bools);
      if (ids.length === 0) return emptyPage();
      where.id = In(ids);
    }

    // Filtros del profesional calculados (calificación / idiomas).
    const profIds = await this.professionalIdsMatching(minRating, languages);
    if (profIds != null) {
      if (profIds.length === 0) return emptyPage();
      where.professionalId = In(profIds);
    }

    // 1. Todos los servicios que cumplen los filtros, solo con las columnas del
    //    ranking (más recientes primero). El orden Pro debe ser GLOBAL: si se
    //    ordenara por página, un Pro de la página 2 saldría detrás de no-Pro.
    const matches = await this.serviceRepo.find({
      where,
      select: { id: true, professionalId: true },
      order: { createdAt: 'DESC' },
    });
    if (matches.length === 0) return emptyPage();

    // 2. "Aparece primero": suscripción activa → al inicio (orden estable).
    const activeSubscriberIds = await this.findActiveSubscriberIds(
      matches.map((match) => match.professionalId),
    );
    const ranked = sortActiveSubscribersFirst(matches, activeSubscriberIds);

    // 3. Solo la página pedida se carga con sus relaciones.
    const pageIds = ranked.slice(skip, skip + take).map((match) => match.id);
    const pageRows = pageIds.length
      ? await this.serviceRepo.find({
          where: { id: In(pageIds) },
          relations: SERVICE_RELATIONS,
        })
      : [];

    const total = matches.length;
    const lastPage = Math.ceil(total / take);
    return {
      data: orderByIds(pageRows, pageIds),
      total,
      professionalsTotal: countDistinctProfessionals(matches),
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  /** Ids (como string) de los profesionales con suscripción activa o en prueba. */
  private async findActiveSubscriberIds(
    professionalIds: (number | string)[],
  ): Promise<Set<string>> {
    const uniqueIds = [...new Set(professionalIds.map(String))];
    if (uniqueIds.length === 0) return new Set();
    const subscribers: { user_id: string }[] =
      await this.serviceRepo.manager.query(
        `SELECT DISTINCT user_id FROM subscriptions
          WHERE user_id = ANY($1::bigint[])
            AND status IN ('active','trialing') AND "deletedAt" IS NULL`,
        [uniqueIds],
      );
    return new Set(subscribers.map((subscriber) => String(subscriber.user_id)));
  }

  /**
   * Servicios con promoción VIGENTE (hora del servidor), paginados. Orden:
   * profesionales Pro (suscripción activa) primero, luego mayor descuento, luego
   * más recientes.
   */
  async findPromos(page = 1, take = 10) {
    const skip = (page - 1) * take;
    // Condición de promo vigente (reutilizada por conteo y ranking).
    const ACTIVE_PROMO_CONDITION = `s.is_active = true AND s."deletedAt" IS NULL
      AND s.promo_enabled = true AND s.promo_price IS NOT NULL
      AND s.promo_start_at IS NOT NULL AND s.promo_end_at IS NOT NULL
      AND now() >= s.promo_start_at AND now() < s.promo_end_at`;

    const countRows: { total: number }[] = await this.serviceRepo.manager.query(
      `SELECT COUNT(*)::int AS total FROM services s WHERE ${ACTIVE_PROMO_CONDITION}`,
    );
    const total = countRows[0]?.total ?? 0;

    const rows: { id: string }[] = await this.serviceRepo.manager.query(
      `SELECT s.id
         FROM services s
         LEFT JOIN subscriptions sub
                ON sub.user_id = s.professional_id
               AND sub.status IN ('active','trialing')
               AND sub."deletedAt" IS NULL
        WHERE ${ACTIVE_PROMO_CONDITION}
        ORDER BY (CASE WHEN sub.id IS NOT NULL THEN 0 ELSE 1 END) ASC,
                 ((s.base_price - s.promo_price) / NULLIF(s.base_price, 0)) DESC,
                 s."createdAt" DESC
        LIMIT $1 OFFSET $2`,
      [take, skip],
    );
    const ids = rows.map((row) => Number(row.id));
    let data: Service[] = [];
    if (ids.length > 0) {
      const found = await this.serviceRepo.find({
        where: { id: In(ids) },
        relations: SERVICE_RELATIONS,
      });
      data = orderByIds(found, ids);
    }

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

  /**
   * Servicios más populares: los que tienen más reservas (bookings). Rellena con
   * servicios activos recientes si no hay suficientes con reservas. Solo activos.
   */
  async findPopular(limit = 8): Promise<Service[]> {
    // 1. Ranking por demanda: reservas (peso 1) + guardados en favoritos
    //    (peso 0.5) — los favoritos son señal de interés aunque aún no reserven.
    const counts: { service_id: string }[] =
      await this.serviceRepo.manager.query(
        `SELECT s.id AS service_id
           FROM services s
           LEFT JOIN (
             SELECT service_id, COUNT(*) AS cnt
               FROM bookings
              WHERE service_id IS NOT NULL AND "deletedAt" IS NULL
              GROUP BY service_id
           ) b ON b.service_id = s.id
           LEFT JOIN (
             SELECT service_id, COUNT(*) AS cnt
               FROM user_favorites
              WHERE service_id IS NOT NULL
              GROUP BY service_id
           ) f ON f.service_id = s.id
          WHERE s."deletedAt" IS NULL
            AND (b.cnt IS NOT NULL OR f.cnt IS NOT NULL)
          ORDER BY (COALESCE(b.cnt, 0) + 0.5 * COALESCE(f.cnt, 0)) DESC
          LIMIT $1`,
        [limit],
      );
    const rankedIds = counts.map((row) => Number(row.service_id));

    // 2. Cargar esos servicios activos, preservando el orden por reservas.
    let services: Service[] = [];
    if (rankedIds.length > 0) {
      const found = await this.serviceRepo.find({
        where: { id: In(rankedIds), isActive: true },
        relations: SERVICE_RELATIONS,
      });
      services = orderByIds(found, rankedIds);
    }

    // 3. Rellenar con servicios activos recientes si faltan.
    if (services.length < limit) {
      const excludeIds = services.map((service) => service.id);
      const fillers = await this.serviceRepo.find({
        where: {
          isActive: true,
          ...(excludeIds.length ? { id: Not(In(excludeIds)) } : {}),
        },
        relations: SERVICE_RELATIONS,
        order: { createdAt: 'DESC' },
        take: limit - services.length,
      });
      services = [...services, ...fillers];
    }

    return services;
  }

  async findOne(uuid: string): Promise<Service> {
    const service = await this.serviceRepo.findOne({
      where: { uuid },
      relations: SERVICE_RELATIONS,
    });
    if (!service) throw new NotFoundException(`Service ${uuid} no encontrado`);
    return service;
  }

  /** Solo el profesional dueño del servicio (o un admin) puede modificarlo. */
  async assertOwnsService(
    uuid: string,
    viewer: { uuid: string; role: UserRole | null },
  ): Promise<void> {
    if (viewer.role === UserRole.ADMIN) return;
    const owned = await this.serviceRepo.exists({
      where: { uuid, professional: { uuid: viewer.uuid } },
    });
    if (!owned) {
      throw new ForbiddenException(
        'Solo puede modificar sus propios servicios.',
      );
    }
  }

  private async resolveWorkId(workUuid?: string): Promise<number | undefined> {
    if (!workUuid) return undefined;
    const work = await this.workRepo.findOne({ where: { uuid: workUuid } });
    if (!work) throw new NotFoundException(`Oficio ${workUuid} no existe`);
    return work.id;
  }

  /** Valida la promoción si está habilitada (precio < base, fin > inicio). */
  private validatePromo(promo: {
    promoEnabled?: boolean | null;
    promoPrice?: number | null;
    promoStartAt?: Date | null;
    promoEndAt?: Date | null;
    basePrice?: number | null;
  }): void {
    if (!promo.promoEnabled) return;
    const buildInputError = (message: string) =>
      new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
    if (
      promo.promoPrice == null ||
      promo.promoStartAt == null ||
      promo.promoEndAt == null
    ) {
      throw buildInputError(
        'La promoción requiere precio, fecha de inicio y fecha de fin.',
      );
    }
    if (
      promo.basePrice != null &&
      Number(promo.promoPrice) >= Number(promo.basePrice)
    ) {
      throw buildInputError(
        'El precio promocional debe ser menor al precio original.',
      );
    }
    if (
      new Date(promo.promoEndAt).getTime() <=
      new Date(promo.promoStartAt).getTime()
    ) {
      throw buildInputError(
        'La fecha de fin de la promoción debe ser posterior a la de inicio.',
      );
    }
  }

  /**
   * Encola el fan-out de promoción a los favoritos si corresponde. Idempotente:
   * solo notifica si la promo está habilitada/vigente y aún no se notificó esa
   * promo (promo_notified_at nulo o anterior al inicio de la nueva promo, para
   * no reenviar cuando el pro apaga/enciende la misma promo). Devuelve true si
   * se encoló.
   */
  private async maybeEnqueuePromoFanout(serviceId: number): Promise<boolean> {
    const promoService = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });
    if (!promoService || !promoService.isActive || !promoService.promoEnabled)
      return false;
    if (
      promoService.promoPrice == null ||
      !promoService.promoStartAt ||
      !promoService.promoEndAt
    )
      return false;
    const now = Date.now();
    if (new Date(promoService.promoEndAt).getTime() <= now) return false; // ya expiró
    const startMs = new Date(promoService.promoStartAt).getTime();
    if (
      promoService.promoNotifiedAt &&
      new Date(promoService.promoNotifiedAt).getTime() >= startMs
    ) {
      return false; // esta promo ya fue notificada
    }

    await this.notificationsQueue.add(
      'promo-favoriters',
      {
        professionalId: promoService.professionalId,
        serviceId: promoService.id,
      },
      // jobId único por promo → dedupe también a nivel de cola.
      { jobId: `promo-${promoService.id}-${startMs}` },
    );
    await this.serviceRepo.update(
      { id: promoService.id },
      { promoNotifiedAt: new Date() },
    );
    return true;
  }

  async create(args: CreateServiceInput): Promise<SuccessResponse> {
    const {
      professionalUuid,
      schedules,
      coverageUuids,
      workUuid,
      attributes,
      ...rest
    } = args;

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional) {
      throw new NotFoundException(
        `Profesional con uuid ${professionalUuid} no existe`,
      );
    }

    this.validatePromo(rest);

    const workId = await this.resolveWorkId(workUuid);

    const service = this.serviceRepo.create({
      ...rest,
      uuid: uuidv4(),
      professional,
      workId,
    });

    const saved = await this.serviceRepo.save(service);
    if (schedules && schedules.length > 0) {
      await this.replaceSchedules(saved.id, schedules);
    }
    if (coverageUuids && coverageUuids.length > 0) {
      await this.setServiceCoverages(saved.id, professional.id, coverageUuids);
    }
    if (attributes && attributes.length > 0) {
      await this.replaceAttributeValues(saved.id, workId, attributes);
    }
    this.eventEmitter.emit('service.created', { uuid: saved.uuid });

    // Si el servicio nace con promo, encola el fan-out a favoritos (async).
    await this.maybeEnqueuePromoFanout(saved.id);

    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateServiceInput): Promise<SuccessResponse> {
    const { uuid, schedules, coverageUuids, workUuid, attributes, ...rest } =
      args;
    const service = await this.findOne(uuid);

    this.validatePromo({
      promoEnabled: rest.promoEnabled ?? service.promoEnabled,
      promoPrice: rest.promoPrice ?? service.promoPrice,
      promoStartAt: rest.promoStartAt ?? service.promoStartAt,
      promoEndAt: rest.promoEndAt ?? service.promoEndAt,
      basePrice: rest.basePrice ?? service.basePrice,
    });

    const workId =
      workUuid !== undefined
        ? await this.resolveWorkId(workUuid)
        : service.workId;

    await this.serviceRepo.update(
      { id: service.id },
      { ...rest, ...(workUuid !== undefined ? { workId } : {}) },
    );
    if (schedules) {
      await this.replaceSchedules(service.id, schedules);
    }
    if (coverageUuids) {
      await this.setServiceCoverages(
        service.id,
        service.professionalId,
        coverageUuids,
      );
    }
    if (attributes) {
      await this.replaceAttributeValues(service.id, workId, attributes);
    }
    this.eventEmitter.emit('service.updated', { uuid });

    // Si con esta edición se activó una promo nueva, notifica a los favoritos.
    await this.maybeEnqueuePromoFanout(service.id);

    return { status: 'ok', uuid };
  }

  async remove(uuid: string): Promise<SuccessResponse> {
    const service = await this.findOne(uuid);
    await this.serviceRepo.softDelete({ id: service.id });
    this.eventEmitter.emit('service.deleted', { uuid });
    return { status: 'ok', uuid };
  }
}
