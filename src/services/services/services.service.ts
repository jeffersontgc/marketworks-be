import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Service } from '../entities/service.entity';
import { User } from '../../users/entities/user.entity';
import { CreateServiceInput } from '../dto/create-service.input';
import { UpdateServiceInput } from '../dto/update-service.input';
import { FetchServicesArgs } from '../dto/fetch-services.args';
import { SuccessResponse } from '../../../utils/models/success';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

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
      relations: { professional: true },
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
      relations: { professional: true },
    });
    if (!service) throw new NotFoundException(`Service ${uuid} no encontrado`);
    return service;
  }

  async create(args: CreateServiceInput): Promise<SuccessResponse> {
    const { professionalUuid, ...rest } = args;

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
    this.eventEmitter.emit('service.created', { uuid: saved.uuid });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateServiceInput): Promise<SuccessResponse> {
    const { uuid, ...rest } = args;
    const service = await this.findOne(uuid);
    await this.serviceRepo.update({ id: service.id }, rest);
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
