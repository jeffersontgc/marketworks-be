import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';

import { ViewRecord } from '../entities/view-record.entity';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { RegisterViewInput } from '../dto/register-view.input';
import { FetchViewersArgs } from '../dto/fetch-viewers.args';
import { ProfessionalViewSummary } from '../models/view-summary';
import { ViewersPaginated } from '../models/viewers-paginated';
import { SuccessResponse } from '../../utils/models/success';
import { ViewType } from '../../utils/enums';

@Injectable()
export class ViewsService {
  constructor(
    @InjectRepository(ViewRecord)
    private readonly viewRepo: Repository<ViewRecord>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
  ) {}

  /**
   * Registra una vista (upsert por viewer + objetivo, incrementando el contador).
   * No cuenta auto-vistas ni entradas inválidas (devuelve `ignored` en silencio).
   */
  async register(input: RegisterViewInput): Promise<SuccessResponse> {
    const viewer = await this.userRepo.findOne({
      where: { uuid: input.viewerUuid },
      relations: { city: true },
    });
    if (!viewer) return { status: 'ignored' };

    let professionalId: number;
    let serviceId: number | null = null;

    if (input.type === ViewType.SERVICE) {
      if (!input.serviceUuid) return { status: 'ignored' };
      const viewedService = await this.serviceRepo.findOne({
        where: { uuid: input.serviceUuid },
      });
      if (!viewedService) return { status: 'ignored' };
      serviceId = viewedService.id;
      professionalId = viewedService.professionalId;
    } else {
      if (!input.professionalUuid) return { status: 'ignored' };
      const viewedProfessional = await this.userRepo.findOne({
        where: { uuid: input.professionalUuid },
      });
      if (!viewedProfessional) return { status: 'ignored' };
      professionalId = viewedProfessional.id;
    }

    // No contar auto-vistas (el profesional viendo lo suyo).
    if (String(viewer.id) === String(professionalId)) {
      return { status: 'ignored' };
    }

    const denorm = {
      viewerFirstname: viewer.firstname,
      viewerLastname: viewer.lastname,
      viewerPictureProfile: viewer.pictureProfile ?? null,
      viewerCityId: viewer.cityId ?? null,
      viewerCityName: viewer.city?.name ?? null,
    };

    const existing = await this.viewRepo.findOne({
      where: {
        viewerId: viewer.id,
        type: input.type,
        professionalId,
        serviceId: serviceId ?? IsNull(),
      },
    });

    if (existing) {
      await this.viewRepo.update(
        { id: existing.id },
        { ...denorm, viewCount: existing.viewCount + 1 },
      );
    } else {
      const row = this.viewRepo.create({
        type: input.type,
        professionalId,
        serviceId,
        viewerId: viewer.id,
        viewCount: 1,
        ...denorm,
      });
      await this.viewRepo.save(row);
    }

    return { status: 'ok' };
  }

  /** Conteos de vistas (perfil + por servicio) — disponibles en todos los planes. */
  async getSummary(professionalUuid: string): Promise<ProfessionalViewSummary> {
    const empty: ProfessionalViewSummary = {
      profileViewsCount: 0,
      profileViewersCount: 0,
      serviceViews: [],
    };
    const viewedProfessional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!viewedProfessional) return empty;
    const proId = viewedProfessional.id;

    const profileAgg: { views: string; viewers: string }[] =
      await this.viewRepo.query(
        `SELECT COALESCE(SUM(view_count), 0)::int AS views, COUNT(*)::int AS viewers
           FROM view_records
          WHERE professional_id = $1 AND type = 'PROFILE'`,
        [proId],
      );

    const serviceRows: {
      uuid: string;
      title: string;
      views: string;
      viewers: string;
    }[] = await this.viewRepo.query(
      `SELECT s.uuid AS uuid,
              s.title AS title,
              COALESCE(SUM(v.view_count), 0)::int AS views,
              COUNT(*)::int AS viewers
         FROM view_records v
         JOIN services s ON s.id = v.service_id
        WHERE v.professional_id = $1 AND v.type = 'SERVICE'
        GROUP BY s.uuid, s.title
        ORDER BY views DESC`,
      [proId],
    );

    return {
      profileViewsCount: Number(profileAgg[0]?.views ?? 0),
      profileViewersCount: Number(profileAgg[0]?.viewers ?? 0),
      serviceViews: serviceRows.map((r) => ({
        serviceUuid: r.uuid,
        title: r.title,
        viewsCount: Number(r.views),
        viewersCount: Number(r.viewers),
      })),
    };
  }

  /** Listado paginado de "quién vio" (perfil o un servicio) — detalle Pro. */
  async getViewers(args: FetchViewersArgs): Promise<ViewersPaginated> {
    const { professionalUuid, serviceUuid, page, take } = args;
    const skip = (page - 1) * take;
    const empty: ViewersPaginated = {
      data: [],
      total: 0,
      currentPage: page,
      prevPage: null,
      nextPage: null,
      lastPage: 0,
    };

    const where: Record<string, unknown> = {};
    if (serviceUuid) {
      const viewedService = await this.serviceRepo.findOne({
        where: { uuid: serviceUuid },
      });
      if (!viewedService) return empty;
      where.serviceId = viewedService.id;
      where.type = ViewType.SERVICE;
    } else if (professionalUuid) {
      const viewedProfessional = await this.userRepo.findOne({
        where: { uuid: professionalUuid },
      });
      if (!viewedProfessional) return empty;
      where.professionalId = viewedProfessional.id;
      where.type = ViewType.PROFILE;
    } else {
      return empty;
    }

    const [data, total] = await this.viewRepo.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
      skip,
      take,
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
}
