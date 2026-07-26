import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RolesResolver } from './roles.resolver';
import { RolesService } from '../services/roles.service';
import { Role } from '../entities/role.entity';

const mockRoleRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
};

describe('RolesResolver', () => {
  let resolver: RolesResolver;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesResolver,
        RolesService,
        { provide: getRepositoryToken(Role), useValue: mockRoleRepo },
      ],
    }).compile();

    resolver = module.get<RolesResolver>(RolesResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });
});
