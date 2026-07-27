import { Injectable, NotFoundException } from '@nestjs/common';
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
    const covs = coverageUuids.length
      ? await this.coverageRepo.find({
          where: { uuid: In(coverageUuids), professionalId },
        })
      : [];
    const relation = this.serviceRepo
      .createQueryBuilder()
      .relation(Service, 'coverages')
      .of(serviceId);
    const current = await relation.loadMany<ProfessionalCoverage>();
    await relation.addAndRemove(
      covs.map((c) => c.id),
      current.map((c) => c.id),
    );
  }

  /** Reemplaza el horario de un servicio con la lista provista. */
  private async replaceSchedules(
    serviceId: number,
    schedules: ServiceScheduleInput[],
  ): Promise<void> {
    await this.scheduleRepo.delete({ serviceId });
    if (schedules.length === 0) return;
    const rows = schedules.map((s) =>
      this.scheduleRepo.create({
        serviceId,
        dayOfWeek: s.dayOfWeek,
        enabled: s.enabled,
        startTime: s.enabled ? (s.startTime ?? undefined) : undefined,
        endTime: s.enabled ? (s.endTime ?? undefined) : undefined,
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

    const defs = await this.workAttrRepo.find({ where: { workId } });
    const byKey = new Map(defs.map((d) => [d.key, d]));

    const rows: ServiceAttributeValue[] = [];
    for (const a of attributes) {
      const def = byKey.get(a.key);
      if (!def) continue; // ignora claves desconocidas

      const hasOptions = !!a.optionValues && a.optionValues.length > 0;
      const hasValue =
        hasOptions ||
        (a.valueText != null && a.valueText !== '') ||
        a.valueNumber != null ||
        a.valueBool != null;
      if (!hasValue) continue; // todo es opcional: no guardar vacíos

      rows.push(
        this.attrValueRepo.create({
          uuid: uuidv4(),
          serviceId,
          attributeId: def.id,
          attributeKey: def.key,
          optionValues: hasOptions ? a.optionValues : undefined,
          valueText: a.valueText ?? undefined,
          valueNumber: a.valueNumber ?? undefined,
          valueBool: a.valueBool ?? undefined,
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
      .filter((f) => f.values && f.values.length > 0)
      .forEach((f, i) => {
        conditions.push(
          `(sav.attribute_key = :ok${i} AND sav.option_values && (:ov${i})::text[])`,
        );
        params[`ok${i}`] = f.key;
        params[`ov${i}`] = f.values;
        keys.add(f.key);
      });

    numerics
      .filter((f) => f.min != null || f.max != null)
      .forEach((f, i) => {
        const parts = [`sav.attribute_key = :nk${i}`];
        if (f.min != null) {
          parts.push(`sav.value_number >= :nmin${i}`);
          params[`nmin${i}`] = f.min;
        }
        if (f.max != null) {
          parts.push(`sav.value_number <= :nmax${i}`);
          params[`nmax${i}`] = f.max;
        }
        conditions.push(`(${parts.join(' AND ')})`);
        params[`nk${i}`] = f.key;
        keys.add(f.key);
      });

    booleans.forEach((f, i) => {
      conditions.push(
        `(sav.attribute_key = :bk${i} AND sav.value_bool = :bv${i})`,
      );
      params[`bk${i}`] = f.key;
      params[`bv${i}`] = f.value;
      keys.add(f.key);
    });

    if (conditions.length === 0) return [];

    const qb = this.attrValueRepo
      .createQueryBuilder('sav')
      .select('sav.service_id', 'service_id')
      .where(conditions.join(' OR '), params)
      .groupBy('sav.service_id')
      .having('COUNT(DISTINCT sav.attribute_key) = :n', { n: keys.size });

    const rows = await qb.getRawMany<{ service_id: string }>();
    return rows.map((r) => Number(r.service_id));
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
    let langIds: number[] | null = null;

    if (minRating != null) {
      const rows: { professional_id: string }[] =
        await this.serviceRepo.manager.query(
          `SELECT professional_id FROM reviews WHERE "deletedAt" IS NULL GROUP BY professional_id HAVING AVG(rating) >= $1`,
          [minRating],
        );
      ratingIds = rows.map((r) => Number(r.professional_id));
    }

    if (languages && languages.length > 0) {
      const rows: { id: string }[] = await this.serviceRepo.manager.query(
        `SELECT id FROM users WHERE languages && $1::text[]`,
        [languages],
      );
      langIds = rows.map((r) => Number(r.id));
    }

    if (ratingIds != null && langIds != null) {
      const set = new Set(langIds);
      return ratingIds.filter((id) => set.has(id));
    }
    return ratingIds ?? langIds;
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

    const [rows, total] = await this.serviceRepo.findAndCount({
      where,
      relations: SERVICE_RELATIONS,
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    // "Aparece primero": los profesionales Pro (suscripción activa) suben al
    // inicio de la página (orden estable → dentro de cada grupo, sigue por fecha).
    const proIds = new Set<number>();
    if (rows.length > 0) {
      const ids = [...new Set(rows.map((r) => r.professionalId))];
      const subs: { user_id: string }[] = await this.serviceRepo.manager.query(
        `SELECT DISTINCT user_id FROM subscriptions
          WHERE user_id = ANY($1::bigint[])
            AND status IN ('active','trialing') AND "deletedAt" IS NULL`,
        [ids],
      );
      subs.forEach((s) => proIds.add(Number(s.user_id)));
    }
    const data = [...rows].sort(
      (a, b) =>
        (proIds.has(a.professionalId) ? 0 : 1) -
        (proIds.has(b.professionalId) ? 0 : 1),
    );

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
   * Servicios con promoción VIGENTE (hora del servidor), paginados. Orden:
   * profesionales Pro (suscripción activa) primero, luego mayor descuento, luego
   * más recientes.
   */
  async findPromos(page = 1, take = 10) {
    const skip = (page - 1) * take;
    // Condición de promo vigente (reutilizada por conteo y ranking).
    const WHERE = `s.is_active = true AND s."deletedAt" IS NULL
      AND s.promo_enabled = true AND s.promo_price IS NOT NULL
      AND s.promo_start_at IS NOT NULL AND s.promo_end_at IS NOT NULL
      AND now() >= s.promo_start_at AND now() < s.promo_end_at`;

    const countRows: { c: number }[] = await this.serviceRepo.manager.query(
      `SELECT COUNT(*)::int AS c FROM services s WHERE ${WHERE}`,
    );
    const total = countRows[0]?.c ?? 0;

    const rows: { id: string }[] = await this.serviceRepo.manager.query(
      `SELECT s.id
         FROM services s
         LEFT JOIN subscriptions sub
                ON sub.user_id = s.professional_id
               AND sub.status IN ('active','trialing')
               AND sub."deletedAt" IS NULL
        WHERE ${WHERE}
        ORDER BY (CASE WHEN sub.id IS NOT NULL THEN 0 ELSE 1 END) ASC,
                 ((s.base_price - s.promo_price) / NULLIF(s.base_price, 0)) DESC,
                 s."createdAt" DESC
        LIMIT $1 OFFSET $2`,
      [take, skip],
    );
    const ids = rows.map((r) => Number(r.id));
    let data: Service[] = [];
    if (ids.length > 0) {
      const found = await this.serviceRepo.find({
        where: { id: In(ids) },
        relations: SERVICE_RELATIONS,
      });
      // `id` es bigint → puede venir como string; mapeamos por String() en ambos.
      const byId = new Map(found.map((s) => [String(s.id), s]));
      data = ids
        .map((id) => byId.get(String(id)))
        .filter((s): s is Service => !!s);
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
    const rankedIds = counts.map((r) => Number(r.service_id));

    // 2. Cargar esos servicios activos, preservando el orden por reservas.
    let services: Service[] = [];
    if (rankedIds.length > 0) {
      const found = await this.serviceRepo.find({
        where: { id: In(rankedIds), isActive: true },
        relations: SERVICE_RELATIONS,
      });
      const byId = new Map(found.map((s) => [String(s.id), s]));
      services = rankedIds
        .map((id) => byId.get(String(id)))
        .filter((s): s is Service => !!s);
    }

    // 3. Rellenar con servicios activos recientes si faltan.
    if (services.length < limit) {
      const excludeIds = services.map((s) => s.id);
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

  private async resolveWorkId(workUuid?: string): Promise<number | undefined> {
    if (!workUuid) return undefined;
    const work = await this.workRepo.findOne({ where: { uuid: workUuid } });
    if (!work) throw new NotFoundException(`Oficio ${workUuid} no existe`);
    return work.id;
  }

  /** Valida la promoción si está habilitada (precio < base, fin > inicio). */
  private validatePromo(p: {
    promoEnabled?: boolean | null;
    promoPrice?: number | null;
    promoStartAt?: Date | null;
    promoEndAt?: Date | null;
    basePrice?: number | null;
  }): void {
    if (!p.promoEnabled) return;
    const bad = (m: string) =>
      new GraphQLError(m, { extensions: { code: 'BAD_USER_INPUT' } });
    if (p.promoPrice == null || p.promoStartAt == null || p.promoEndAt == null) {
      throw bad('La promoción requiere precio, fecha de inicio y fecha de fin.');
    }
    if (p.basePrice != null && Number(p.promoPrice) >= Number(p.basePrice)) {
      throw bad('El precio promocional debe ser menor al precio original.');
    }
    if (new Date(p.promoEndAt).getTime() <= new Date(p.promoStartAt).getTime()) {
      throw bad('La fecha de fin de la promoción debe ser posterior a la de inicio.');
    }
  }

  /**
   * Encola el fan-out de promoción a seguidores si corresponde. Idempotente:
   * solo notifica si la promo está habilitada/vigente y aún no se notificó esa
   * promo (promo_notified_at nulo o anterior al inicio de la nueva promo, para
   * no reenviar cuando el pro apaga/enciende la misma promo). Devuelve true si
   * se encoló.
   */
  private async maybeEnqueuePromoFanout(serviceId: number): Promise<boolean> {
    const svc = await this.serviceRepo.findOne({ where: { id: serviceId } });
    if (!svc || !svc.isActive || !svc.promoEnabled) return false;
    if (svc.promoPrice == null || !svc.promoStartAt || !svc.promoEndAt)
      return false;
    const now = Date.now();
    if (new Date(svc.promoEndAt).getTime() <= now) return false; // ya expiró
    const startMs = new Date(svc.promoStartAt).getTime();
    if (
      svc.promoNotifiedAt &&
      new Date(svc.promoNotifiedAt).getTime() >= startMs
    ) {
      return false; // esta promo ya fue notificada
    }

    await this.notificationsQueue.add(
      'promo-followers',
      { professionalId: svc.professionalId, serviceId: svc.id },
      // jobId único por promo → dedupe también a nivel de cola.
      { jobId: `promo-${svc.id}-${startMs}` },
    );
    await this.serviceRepo.update(
      { id: svc.id },
      { promoNotifiedAt: new Date() },
    );
    return true;
  }

  /** Encola el aviso de servicio nuevo a los seguidores del profesional. */
  private async enqueueNewServiceFanout(serviceId: number): Promise<void> {
    const svc = await this.serviceRepo.findOne({ where: { id: serviceId } });
    if (!svc || !svc.isActive) return;
    await this.notificationsQueue.add(
      'new-service-followers',
      { professionalId: svc.professionalId, serviceId: svc.id },
      { jobId: `newsvc-${svc.id}` },
    );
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

    // Fan-out a seguidores (async, por lotes en la cola). Si el servicio nace
    // con promo, la notificación de promo tiene prioridad (evita duplicar).
    const promoQueued = await this.maybeEnqueuePromoFanout(saved.id);
    if (!promoQueued) await this.enqueueNewServiceFanout(saved.id);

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

    // Si con esta edición se activó una promo nueva, notifica a los seguidores.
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
