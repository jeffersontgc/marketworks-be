import { Test, TestingModule } from '@nestjs/testing';
import { FilesService } from '../services/files.service';
import config from '../../config';

// El servicio construye el cliente S3 en el constructor: config mínimo de s3.
const mockConfig = {
  s3: {
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
    region: 'us-east-1',
    bucket: 'test-bucket',
  },
};

describe('FilesService', () => {
  let service: FilesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FilesService,
        { provide: config.KEY, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<FilesService>(FilesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
