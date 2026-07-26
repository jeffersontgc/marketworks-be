import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In, Not } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { Work } from '../entities/work.entity';
import { CreateWorkInput } from '../dto/create-work.input';
import { UpdateWorkInput } from '../dto/update-work.input';
import { FetchWorksArgs } from '../dto/fetch-works.args';
import { SuccessResponse } from '../../utils/models/success';

@Injectable()
export class WorksService {
  constructor(
    @InjectRepository(Work)
    private readonly workRepo: Repository<Work>,
  ) {}

  /**
   * Oficios más populares: los que tienen más profesionales. Rellena con otros
   * oficios si faltan, para que las categorías nunca queden cortas.
   */
  async findPopular(limit = 12): Promise<Work[]> {
    const rows: { work_type_id: string }[] = await this.workRepo.manager.query(
      `SELECT u.work_type_id
         FROM users u
         JOIN roles r ON r.id = u.role_id
        WHERE u.work_type_id IS NOT NULL
          AND u."deletedAt" IS NULL
          AND r.value = 'PROFESSIONAL'
        GROUP BY u.work_type_id
        ORDER BY COUNT(*) DESC
        LIMIT $1`,
      [limit],
    );
    const rankedIds = rows.map((r) => Number(r.work_type_id));

    let works: Work[] = [];
    if (rankedIds.length > 0) {
      const found = await this.workRepo.find({ where: { id: In(rankedIds) } });
      const byId = new Map(found.map((w) => [String(w.id), w]));
      works = rankedIds
        .map((id) => byId.get(String(id)))
        .filter((w): w is Work => !!w);
    }

    if (works.length < limit) {
      const excludeIds = works.map((w) => w.id);
      const fillers = await this.workRepo.find({
        where: excludeIds.length ? { id: Not(In(excludeIds)) } : {},
        order: { createdAt: 'DESC' },
        take: limit - works.length,
      });
      works = [...works, ...fillers];
    }

    return works;
  }

  async findAll(args: FetchWorksArgs) {
    const { page, take, search } = args;
    const skip = (page - 1) * take;

    const [data, total] = await this.workRepo.findAndCount({
      where: search ? { name: ILike(`%${search}%`) } : {},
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

  async findOne(uuid: string): Promise<Work> {
    const work = await this.workRepo.findOne({
      where: { uuid },
      relations: { attributes: { options: true } },
      order: {
        attributes: { sortOrder: 'ASC', options: { sortOrder: 'ASC' } },
      },
    });
    if (!work)
      throw new NotFoundException(`Work con uuid ${uuid} no encontrado`);
    return work;
  }

  async create(args: CreateWorkInput): Promise<SuccessResponse> {
    const work = this.workRepo.create({ ...args, uuid: uuidv4() });
    const saved = await this.workRepo.save(work);
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateWorkInput): Promise<SuccessResponse> {
    const { uuid, ...rest } = args;
    const work = await this.findOne(uuid);
    await this.workRepo.update({ id: work.id }, rest);
    return { status: 'ok', uuid };
  }

  async remove(uuid: string): Promise<SuccessResponse> {
    const work = await this.findOne(uuid);
    await this.workRepo.softDelete({ id: work.id });
    return { status: 'ok', uuid };
  }
}
