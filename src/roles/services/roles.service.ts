import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';

import { Role } from '../entities/role.entity';
import { CreateRoleInput } from '../dto/create-role.input';
import { UpdateRoleInput } from '../dto/update-role.input';

@Injectable()
export class RolesService {
  constructor(@InjectRepository(Role) private roleRepo: Repository<Role>) {}

  create(args: CreateRoleInput) {
    return 'This action adds a new role';
  }

  findAll() {
    return `This action returns all roles`;
  }

  findByName(name: string) {
    return this.roleRepo
      .createQueryBuilder('role')
      .where('role.value = :name', {
        name: name,
      })
      .getOne();
  }

  findByNames(names: string[]) {
    return this.roleRepo
      .createQueryBuilder('role')
      .where('role.value IN (:...names)', { names })
      .getMany();
  }

  findOne(name: string) {
    return this.roleRepo.findOne({ where: { value: ILike(name) as any } });
  }

  update(id: number, args: UpdateRoleInput) {
    return `This action updates a #${id} role`;
  }

  remove(id: number) {
    return `This action removes a #${id} role`;
  }
}
