import { Test, TestingModule } from '@nestjs/testing';
import { FilesController } from '../controllers/files.controller';
import { FilesService } from '../services/files.service';

const mockFilesService = {
  uploadFile: jest.fn(),
};

describe('FilesController', () => {
  let controller: FilesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FilesController],
      providers: [{ provide: FilesService, useValue: mockFilesService }],
    }).compile();

    controller = module.get<FilesController>(FilesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
