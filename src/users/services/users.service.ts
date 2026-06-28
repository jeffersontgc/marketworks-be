import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { User } from '../entities/user.entity';
import { CreateUserInput } from '../dto/create-user.input';
import { UpdateUserInput } from '../dto/update-user.input';
import { FetchUsersArgs } from '../dto/fetch-users.args';
import { SuccessResponse } from '../../utils/models/success';
import { BanStatus } from '../../utils/enums';
import { City } from '../../cities/entities/city.entity';
import { Municipality } from '../../municipalities/entities/municipality.entity';
import { Work } from '../../works/entities/work.entity';
import { Role } from '../../roles/entities/role.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';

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
    private readonly eventEmitter: EventEmitter2,
  ) {}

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

    await this.userRepo.save({
      ...user,
      ...updateData,
    });

    // Emitir evento de ban si el campo banType fue modificado
    if (rest.banType !== undefined) {
      const event =
        rest.banType === BanStatus.ACTIVE ? 'user.unbanned' : 'user.banned';
      this.eventEmitter.emit(event, { userUuid: uuid });
    }

    return { status: 'ok', uuid };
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
