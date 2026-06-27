import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Municipality } from '../entities/municipality.entity';

@Injectable()
export class MunicipalitiesService {
  constructor(
    @InjectRepository(Municipality)
    private readonly municipalityRepo: Repository<Municipality>,
  ) {}

  async findAllByCity(cityUuid: string): Promise<Municipality[]> {
    return this.municipalityRepo.find({
      where: { city: { uuid: cityUuid } },
      relations: { city: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(uuid: string): Promise<Municipality | null> {
    return this.municipalityRepo.findOne({
      where: { uuid },
      relations: { city: true },
    });
  }
}
