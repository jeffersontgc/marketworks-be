import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Service } from '../entities/service.entity';
import { ServiceSchedule } from '../entities/service-schedule.entity';
import { ProfessionalCoverage } from '../../users/entities/professional-coverage.entity';
import { User } from '../../users/entities/user.entity';
import { CreateServiceInput } from '../dto/create-service.input';
import { UpdateServiceInput } from '../dto/update-service.input';
import { ServiceScheduleInput } from '../dto/service-schedule.input';
import { FetchServicesArgs } from '../dto/fetch-services.args';
import { SuccessResponse } from '../../utils/models/success';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(ServiceSchedule)
    private readonly scheduleRepo: Repository<ServiceSchedule>,
    @InjectRepository(ProfessionalCoverage)
    private readonly coverageRepo: Repository<ProfessionalCoverage>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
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

  async findAll(args: FetchServicesArgs) {
    const { page, take, search, professionalUuid } = args;
    const skip = (page - 1) * take;

    const where: any = {};
    if (search) {
      where.title = ILike(`%${search}%`);
    }
    if (professionalUuid) {
      where.professional = { uuid: professionalUuid };
    }

    const [data, total] = await this.serviceRepo.findAndCount({
      where,
      relations: { professional: true, schedules: true, coverages: true },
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

  async findOne(uuid: string): Promise<Service> {
    const service = await this.serviceRepo.findOne({
      where: { uuid },
      relations: { professional: true, schedules: true, coverages: true },
    });
    if (!service) throw new NotFoundException(`Service ${uuid} no encontrado`);
    return service;
  }

  async create(args: CreateServiceInput): Promise<SuccessResponse> {
    const { professionalUuid, schedules, coverageUuids, ...rest } = args;

    const professional = await this.userRepo.findOne({
      where: { uuid: professionalUuid },
    });
    if (!professional) {
      throw new NotFoundException(
        `Profesional con uuid ${professionalUuid} no existe`,
      );
    }

    const service = this.serviceRepo.create({
      ...rest,
      uuid: uuidv4(),
      professional,
    });

    const saved = await this.serviceRepo.save(service);
    if (schedules && schedules.length > 0) {
      await this.replaceSchedules(saved.id, schedules);
    }
    if (coverageUuids && coverageUuids.length > 0) {
      await this.setServiceCoverages(saved.id, professional.id, coverageUuids);
    }
    this.eventEmitter.emit('service.created', { uuid: saved.uuid });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateServiceInput): Promise<SuccessResponse> {
    const { uuid, schedules, coverageUuids, ...rest } = args;
    const service = await this.findOne(uuid);
    await this.serviceRepo.update({ id: service.id }, rest);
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
    this.eventEmitter.emit('service.updated', { uuid });
    return { status: 'ok', uuid };
  }

  async remove(uuid: string): Promise<SuccessResponse> {
    const service = await this.findOne(uuid);
    await this.serviceRepo.softDelete({ id: service.id });
    this.eventEmitter.emit('service.deleted', { uuid });
    return { status: 'ok', uuid };
  }
}
