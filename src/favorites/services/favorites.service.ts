import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not } from 'typeorm';

import { UserFavorite } from '../entities/user-favorite.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import {
  FavoriteUuids,
  FavoriteProfessionalsPaginated,
} from '../models/favorites';
import { SuccessResponse } from '../../utils/models/success';

/** Relaciones necesarias para pintar la card de un servicio favorito. */
const FAVORITE_SERVICE_RELATIONS = {
  professional: { city: true },
  work: true,
} as const;

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(UserFavorite)
    private readonly favRepo: Repository<UserFavorite>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
  ) {}

  /** Marca/desmarca un servicio. Devuelve `added` o `removed`. */
  async toggleService(
    userUuid: string,
    serviceUuid: string,
  ): Promise<SuccessResponse> {
    const [user, service] = await Promise.all([
      this.userRepo.findOne({ where: { uuid: userUuid } }),
      this.serviceRepo.findOne({ where: { uuid: serviceUuid } }),
    ]);
    if (!user || !service) return { status: 'ignored' };

    const existing = await this.favRepo.findOne({
      where: { userId: user.id, serviceId: service.id },
    });
    if (existing) {
      await this.favRepo.delete({ id: existing.id });
      return { status: 'removed' };
    }
    await this.favRepo.save(
      this.favRepo.create({ userId: user.id, serviceId: service.id }),
    );
    return { status: 'added' };
  }

  /** Marca/desmarca un profesional. Devuelve `added` o `removed`. */
  async toggleProfessional(
    userUuid: string,
    professionalUuid: string,
  ): Promise<SuccessResponse> {
    if (userUuid === professionalUuid) return { status: 'ignored' };
    const [user, professional] = await Promise.all([
      this.userRepo.findOne({ where: { uuid: userUuid } }),
      this.userRepo.findOne({ where: { uuid: professionalUuid } }),
    ]);
    if (!user || !professional) return { status: 'ignored' };

    const existing = await this.favRepo.findOne({
      where: { userId: user.id, professionalId: professional.id },
    });
    if (existing) {
      await this.favRepo.delete({ id: existing.id });
      return { status: 'removed' };
    }
    await this.favRepo.save(
      this.favRepo.create({ userId: user.id, professionalId: professional.id }),
    );
    return { status: 'added' };
  }

  /** UUIDs favoritos del usuario (una query liviana para pintar corazones). */
  async getUuids(userUuid: string): Promise<FavoriteUuids> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return { serviceUuids: [], professionalUuids: [] };

    const [services, pros]: [{ uuid: string }[], { uuid: string }[]] =
      await Promise.all([
        this.favRepo.query(
          `SELECT s.uuid FROM user_favorites f
             JOIN services s ON s.id = f.service_id
            WHERE f.user_id = $1 AND f.service_id IS NOT NULL`,
          [user.id],
        ),
        this.favRepo.query(
          `SELECT u.uuid FROM user_favorites f
             JOIN users u ON u.id = f.professional_id
            WHERE f.user_id = $1 AND f.professional_id IS NOT NULL`,
          [user.id],
        ),
      ]);

    return {
      serviceUuids: services.map((r) => r.uuid),
      professionalUuids: pros.map((r) => r.uuid),
    };
  }

  /** Servicios favoritos paginados (más recientes primero). */
  async getFavoriteServices(userUuid: string, page = 1, take = 10) {
    const empty = {
      data: [] as Service[],
      total: 0,
      currentPage: page,
      prevPage: null,
      nextPage: null,
      lastPage: 0,
    };
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return empty;

    const [total, rows] = await Promise.all([
      this.favRepo.count({
        where: { userId: user.id, serviceId: Not(IsNull()) },
      }),
      this.favRepo.find({
        where: { userId: user.id, serviceId: Not(IsNull()) },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * take,
        take,
      }),
    ]);

    const ids = rows.map((r) => Number(r.serviceId));
    let data: Service[] = [];
    if (ids.length > 0) {
      const found = await this.serviceRepo.find({
        where: { id: In(ids) },
        relations: FAVORITE_SERVICE_RELATIONS,
      });
      // bigint → puede venir como string: mapear con String() en ambos lados.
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

  /** Profesionales favoritos paginados con rating agregado (más recientes primero). */
  async getFavoriteProfessionals(
    userUuid: string,
    page = 1,
    take = 10,
  ): Promise<FavoriteProfessionalsPaginated> {
    const empty: FavoriteProfessionalsPaginated = {
      data: [],
      total: 0,
      currentPage: page,
      nextPage: null,
    };
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return empty;

    const countRows: { c: string }[] = await this.favRepo.query(
      `SELECT COUNT(*) AS c FROM user_favorites
        WHERE user_id = $1 AND professional_id IS NOT NULL`,
      [user.id],
    );
    const total = Number(countRows[0]?.c ?? 0);

    const rows: {
      uuid: string;
      professional_uuid: string;
      firstname: string;
      lastname: string;
      picture: string | null;
      is_verified: boolean;
      profession: string | null;
      city_name: string | null;
      rating: number | null;
      reviews_count: string;
    }[] = await this.favRepo.query(
      `SELECT f.uuid AS uuid,
              p.uuid AS professional_uuid,
              p.firstname AS firstname,
              p.lastname AS lastname,
              p.picture_profile AS picture,
              p.is_verified AS is_verified,
              w.name AS profession,
              c.name AS city_name,
              COALESCE(AVG(r.rating), 0)::float AS rating,
              COUNT(r.id)::int AS reviews_count
         FROM user_favorites f
         JOIN users p ON p.id = f.professional_id
         LEFT JOIN works w ON w.id = p.work_type_id
         LEFT JOIN cities c ON c.id = p.city_id
         LEFT JOIN reviews r ON r.professional_id = p.id AND r."deletedAt" IS NULL
        WHERE f.user_id = $1 AND f.professional_id IS NOT NULL
        GROUP BY f.uuid, f.created_at, p.uuid, p.firstname, p.lastname,
                 p.picture_profile, p.is_verified, w.name, c.name
        ORDER BY f.created_at DESC
        LIMIT $2 OFFSET $3`,
      [user.id, take, (page - 1) * take],
    );

    const lastPage = Math.ceil(total / take);
    return {
      data: rows.map((r) => ({
        uuid: r.uuid,
        professionalUuid: r.professional_uuid,
        firstname: r.firstname,
        lastname: r.lastname,
        pictureProfile: r.picture,
        isVerified: r.is_verified,
        profession: r.profession,
        cityName: r.city_name,
        rating: Number(r.rating ?? 0),
        reviewsCount: Number(r.reviews_count ?? 0),
      })),
      total,
      currentPage: page,
      nextPage: page + 1 > lastPage ? null : page + 1,
    };
  }
}
