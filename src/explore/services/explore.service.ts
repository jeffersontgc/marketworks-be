import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Work } from '../../works/entities/work.entity';
import { NearbyProfessionalsArgs } from '../dto/nearby-professionals.args';
import { TrendingWorksArgs } from '../dto/trending-works.args';
import { NearbyProfessional } from '../models/nearby-professional';
import { TrendingWork } from '../models/trending-work';
import {
  approximateCoordinate,
  boundingBoxDeltas,
  computeGrowthPercent,
  currentDayOfWeek,
  haversineDistanceSql,
  roundDistanceKm,
} from '../explore.helpers';
import {
  TREND_BOOKING_WEIGHT,
  TREND_MIN_CURRENT_SCORE,
  TREND_MIN_GROWTH_PERCENT,
  TREND_MIN_PREVIOUS_SCORE,
  TREND_VIEW_WEIGHT,
  TREND_WINDOW_DAYS,
} from '../explore.constants';

/**
 * Profesionales activos dentro del radio, que cubren el punto del cliente y
 * tienen al menos un servicio activo (del oficio pedido, si se filtra).
 * El rectángulo (`BETWEEN`) prefiltra con el índice geo; la distancia exacta
 * y la cobertura se calculan solo sobre esos candidatos.
 */
const NEARBY_PROFESSIONALS_SQL = `
  WITH candidates AS (
    SELECT u.id, ${haversineDistanceSql('u.latitude', 'u.longitude')} AS distance_km
      FROM users u
      JOIN roles r ON r.id = u.role_id
     WHERE r.value = 'PROFESSIONAL'
       AND u."deletedAt" IS NULL
       AND u.ban_type = 'ACTIVE'
       AND u.latitude BETWEEN $1::float8 - $4::float8 AND $1::float8 + $4::float8
       AND u.longitude BETWEEN $2::float8 - $5::float8 AND $2::float8 + $5::float8
       AND (NOT $8::boolean OR u.is_verified)
       AND (NOT $9::boolean OR u.handles_emergencies)
  )
  SELECT c.id::text AS "professionalId",
         c.distance_km::float8 AS "distanceKm",
         offer.from_price::float8 AS "fromPrice",
         offer.is_available_today AS "isAvailableToday"
    FROM candidates c
    JOIN LATERAL (
      SELECT MIN(s.base_price) AS from_price,
             BOOL_OR(ss.service_id IS NOT NULL) AS is_available_today
        FROM services s
        LEFT JOIN service_schedules ss
          ON ss.service_id = s.id AND ss.enabled AND ss.day_of_week = $6
       WHERE s.professional_id = c.id
         AND s.is_active AND s."deletedAt" IS NULL
         AND ($7::bigint IS NULL OR s.work_id = $7::bigint)
      HAVING COUNT(s.id) > 0
    ) offer ON true
   WHERE c.distance_km <= $3::float8
     AND (NOT $10::boolean OR offer.is_available_today)
     AND ($11::float8 IS NULL OR (
       SELECT AVG(rv.rating) FROM reviews rv
        WHERE rv.professional_id = c.id AND rv."deletedAt" IS NULL
     ) >= $11::float8)
     AND EXISTS (
       SELECT 1 FROM professional_coverages pc
        WHERE pc.professional_id = c.id AND pc."deletedAt" IS NULL
          AND (pc.all_coverage OR (
            pc.latitude IS NOT NULL AND pc.longitude IS NOT NULL AND pc.radius_km IS NOT NULL
            AND ${haversineDistanceSql('pc.latitude', 'pc.longitude')} <= pc.radius_km))
     )
   ORDER BY c.distance_km ASC
   LIMIT $12`;

/**
 * Actividad por oficio en las dos últimas ventanas: reservas de clientes de la
 * ciudad y nuevas visitas a servicios desde esa ciudad (sin ciudad = país).
 */
const TRENDING_WORKS_SQL = `
  WITH activity AS (
    SELECT s.work_id, b."createdAt" AS happened_at, ${TREND_BOOKING_WEIGHT} AS weight
      FROM bookings b
      JOIN services s ON s.id = b.service_id
      JOIN users client ON client.id = b.client_id
     WHERE b."deletedAt" IS NULL
       AND s.work_id IS NOT NULL
       AND b."createdAt" >= now() - make_interval(days => $2::int * 2)
       AND ($1::bigint IS NULL OR client.city_id = $1::bigint)
    UNION ALL
    SELECT s.work_id, v.created_at, ${TREND_VIEW_WEIGHT}
      FROM view_records v
      JOIN services s ON s.id = v.service_id
     WHERE s.work_id IS NOT NULL
       AND v.created_at >= now() - make_interval(days => $2::int * 2)
       AND ($1::bigint IS NULL OR v.viewer_city_id = $1::bigint)
  )
  SELECT work_id::text AS "workId",
         COALESCE(SUM(weight) FILTER (WHERE happened_at >= now() - make_interval(days => $2::int)), 0)::int AS "currentScore",
         COALESCE(SUM(weight) FILTER (WHERE happened_at < now() - make_interval(days => $2::int)), 0)::int AS "previousScore"
    FROM activity
   GROUP BY work_id
  HAVING COALESCE(SUM(weight) FILTER (WHERE happened_at >= now() - make_interval(days => $2::int)), 0) >= $3`;

interface NearbyRow {
  professionalId: string;
  distanceKm: number;
  fromPrice: number | null;
  isAvailableToday: boolean;
}

interface TrendRow {
  workId: string;
  currentScore: number;
  previousScore: number;
}

@Injectable()
export class ExploreService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Work)
    private readonly workRepo: Repository<Work>,
  ) {}

  /** Mapa "cerca de usted": ordenados por distancia, con ubicación aproximada. */
  async findNearbyProfessionals(
    args: NearbyProfessionalsArgs,
  ): Promise<NearbyProfessional[]> {
    const workId = args.workUuid ? await this.findWorkId(args.workUuid) : null;
    if (args.workUuid && workId === null) return [];

    const { latitudeDelta, longitudeDelta } = boundingBoxDeltas(
      args.latitude,
      args.radiusKm,
    );
    const rows: NearbyRow[] = await this.userRepo.query(
      NEARBY_PROFESSIONALS_SQL,
      [
        args.latitude,
        args.longitude,
        args.radiusKm,
        latitudeDelta,
        longitudeDelta,
        currentDayOfWeek(),
        workId,
        args.verifiedOnly ?? false,
        args.handlesEmergencies ?? false,
        args.availableToday ?? false,
        args.minRating ?? null,
        args.take,
      ],
    );
    if (rows.length === 0) return [];

    const professionals = await this.userRepo.find({
      where: { id: In(rows.map((row) => row.professionalId)) },
      relations: { city: true, workType: true },
    });
    const professionalsById = new Map(
      professionals.map((professional) => [
        String(professional.id),
        professional,
      ]),
    );

    return rows.flatMap((row) => {
      const professional = professionalsById.get(row.professionalId);
      if (!professional) return [];
      return [
        {
          professional,
          distanceKm: roundDistanceKm(row.distanceKm),
          approxLatitude: approximateCoordinate(Number(professional.latitude)),
          approxLongitude: approximateCoordinate(
            Number(professional.longitude),
          ),
          fromPrice: row.fromPrice,
          isAvailableToday: row.isAvailableToday,
        },
      ];
    });
  }

  /** "En tendencia en su zona": oficios que más crecen esta semana. */
  async findTrendingWorks(args: TrendingWorksArgs): Promise<TrendingWork[]> {
    const cityId = args.cityUuid ? await this.findCityId(args.cityUuid) : null;
    if (args.cityUuid && cityId === null) return [];

    const rows: TrendRow[] = await this.workRepo.query(TRENDING_WORKS_SQL, [
      cityId,
      TREND_WINDOW_DAYS,
      TREND_MIN_CURRENT_SCORE,
    ]);
    const trends = rows
      .filter((row) => row.previousScore >= TREND_MIN_PREVIOUS_SCORE)
      .map((row) => ({
        workId: row.workId,
        growthPercent: computeGrowthPercent(
          row.currentScore,
          row.previousScore,
        ),
      }))
      .filter((trend) => trend.growthPercent >= TREND_MIN_GROWTH_PERCENT)
      .sort((first, second) => second.growthPercent - first.growthPercent)
      .slice(0, args.limit);
    if (trends.length === 0) return [];

    const works = await this.workRepo.find({
      where: { id: In(trends.map((trend) => trend.workId)) },
    });
    const worksById = new Map(works.map((work) => [String(work.id), work]));
    return trends.flatMap((trend) => {
      const work = worksById.get(trend.workId);
      return work ? [{ work, growthPercent: trend.growthPercent }] : [];
    });
  }

  private async findWorkId(workUuid: string): Promise<number | null> {
    const work = await this.workRepo.findOne({
      where: { uuid: workUuid },
      select: { id: true },
    });
    return work?.id ?? null;
  }

  private async findCityId(cityUuid: string): Promise<number | null> {
    const rows: { id: string }[] = await this.workRepo.query(
      `SELECT id::text AS id FROM cities WHERE uuid = $1 LIMIT 1`,
      [cityUuid],
    );
    return rows[0] ? Number(rows[0].id) : null;
  }
}
