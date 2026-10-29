import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';
import {
  activePromoSql,
  promoDiscountRatioSql,
} from '../../services/services/active-promo.sql';
import {
  boundingBoxDeltas,
  coversPointSql,
  haversineDistanceSql,
  roundDistanceKm,
} from '../../explore/explore.helpers';
import {
  FavoritePromotionsArgs,
  NearbyPromotionsArgs,
} from '../dto/promotions.args';
import { Promotion } from '../models/promotion';

const PROMOTION_RELATIONS = { professional: { workType: true } } as const;

/** Profesional que puede aparecer: activo y sin ban. */
const ELIGIBLE_PROFESSIONAL_SQL = `u."deletedAt" IS NULL AND u.ban_type = 'ACTIVE'`;

/**
 * Promos vigentes de profesionales dentro del radio que cubren el punto del
 * cliente: más cercanas primero y, a igual distancia, mayor descuento.
 */
const NEARBY_PROMOTIONS_SQL = `
  SELECT s.id::text AS "serviceId",
         ${haversineDistanceSql('u.latitude', 'u.longitude')}::float8 AS "distanceKm"
    FROM services s
    JOIN users u ON u.id = s.professional_id
   WHERE ${activePromoSql('s')}
     AND ${ELIGIBLE_PROFESSIONAL_SQL}
     AND u.latitude BETWEEN $1::float8 - $4::float8 AND $1::float8 + $4::float8
     AND u.longitude BETWEEN $2::float8 - $5::float8 AND $2::float8 + $5::float8
     AND ${haversineDistanceSql('u.latitude', 'u.longitude')} <= $3::float8
     AND ${coversPointSql('u.id')}
   ORDER BY "distanceKm" ASC, ${promoDiscountRatioSql('s')} DESC
   LIMIT $6`;

/**
 * Promos vigentes de los profesionales favoritos del cliente y de sus
 * servicios guardados: mayor descuento primero. La distancia es opcional.
 */
const FAVORITE_PROMOTIONS_SQL = `
  SELECT s.id::text AS "serviceId",
         ${haversineDistanceSql('u.latitude', 'u.longitude')}::float8 AS "distanceKm"
    FROM services s
    JOIN users u ON u.id = s.professional_id
   WHERE ${activePromoSql('s')}
     AND ${ELIGIBLE_PROFESSIONAL_SQL}
     AND (
       s.id IN (SELECT f.service_id FROM user_favorites f
                 WHERE f.user_id = $3 AND f.service_id IS NOT NULL)
       OR s.professional_id IN (SELECT f.professional_id FROM user_favorites f
                                 WHERE f.user_id = $3 AND f.professional_id IS NOT NULL)
     )
   ORDER BY ${promoDiscountRatioSql('s')} DESC, s.promo_end_at ASC
   LIMIT $4`;

interface PromotionRow {
  serviceId: string;
  distanceKm: number | null;
}

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async findNearby(args: NearbyPromotionsArgs): Promise<Promotion[]> {
    const { latitudeDelta, longitudeDelta } = boundingBoxDeltas(
      args.latitude,
      args.radiusKm,
    );
    const rows: PromotionRow[] = await this.serviceRepo.query(
      NEARBY_PROMOTIONS_SQL,
      [
        args.latitude,
        args.longitude,
        args.radiusKm,
        latitudeDelta,
        longitudeDelta,
        args.take,
      ],
    );
    return this.toPromotions(rows);
  }

  async findFavorites(
    userUuid: string,
    args: FavoritePromotionsArgs,
  ): Promise<Promotion[]> {
    const user = await this.userRepo.findOne({
      where: { uuid: userUuid },
      select: { id: true },
    });
    if (!user) return [];
    const rows: PromotionRow[] = await this.serviceRepo.query(
      FAVORITE_PROMOTIONS_SQL,
      [args.latitude ?? null, args.longitude ?? null, user.id, args.take],
    );
    return this.toPromotions(rows);
  }

  /** Carga los servicios respetando el orden de la consulta. */
  private async toPromotions(rows: PromotionRow[]): Promise<Promotion[]> {
    if (rows.length === 0) return [];
    const services = await this.serviceRepo.find({
      where: { id: In(rows.map((row) => row.serviceId)) },
      relations: PROMOTION_RELATIONS,
    });
    const servicesById = new Map(
      services.map((service) => [String(service.id), service]),
    );
    return rows.flatMap((row) => {
      const service = servicesById.get(row.serviceId);
      if (!service) return [];
      return [
        {
          service,
          discountPercent: getDiscountPercent(service),
          distanceKm:
            row.distanceKm == null ? null : roundDistanceKm(row.distanceKm),
        },
      ];
    });
  }
}

/** −30% a partir del precio base y el de promo (0 si faltan datos). */
export const getDiscountPercent = (service: Service): number => {
  const basePrice = Number(service.basePrice);
  const promoPrice = Number(service.promoPrice);
  if (!(basePrice > 0) || !(promoPrice >= 0)) return 0;
  return Math.round((1 - promoPrice / basePrice) * 100);
};
