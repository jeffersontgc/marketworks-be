import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { City } from '../entities/city.entity';

@Injectable()
export class CitiesService {
  constructor(
    @InjectRepository(City)
    private readonly cityRepo: Repository<City>,
  ) {}

  async findAll(): Promise<City[]> {
    return this.cityRepo.find({
      relations: { municipalities: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(uuid: string): Promise<City | null> {
    return this.cityRepo.findOne({
      where: { uuid },
      relations: { municipalities: true },
    });
  }
}
