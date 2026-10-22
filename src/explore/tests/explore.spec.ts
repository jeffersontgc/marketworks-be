import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ExploreService } from '../services/explore.service';
import { User } from '../../users/entities/user.entity';
import { Work } from '../../works/entities/work.entity';
import { DayOfWeek } from '../../utils/enums';
import {
  approximateCoordinate,
  boundingBoxDeltas,
  computeGrowthPercent,
  currentDayOfWeek,
  roundDistanceKm,
} from '../explore.helpers';

describe('explore.helpers', () => {
  it('redondea la ubicación pública a ~550 m', () => {
    expect(approximateCoordinate(12.13612)).toBe(12.135);
    expect(approximateCoordinate(-86.25188)).toBe(-86.25);
  });

  it('la distancia se muestra con un decimal', () => {
    expect(roundDistanceKm(7.0849)).toBe(7.1);
  });

  it('el rectángulo de prefiltro contiene el círculo (más ancho en longitud)', () => {
    const { latitudeDelta, longitudeDelta } = boundingBoxDeltas(12.1, 10);
    expect(latitudeDelta).toBeCloseTo(10 / 111.32, 5);
    expect(longitudeDelta).toBeGreaterThan(latitudeDelta);
  });

  it('el día de hoy se toma en hora de Nicaragua, no en UTC', () => {
    // Lunes 02:00 UTC = domingo 20:00 en Managua.
    expect(currentDayOfWeek(new Date('2026-10-19T02:00:00Z'))).toBe(
      DayOfWeek.SUNDAY,
    );
  });

  it('crecimiento porcentual frente a la semana anterior', () => {
    expect(computeGrowthPercent(13, 10)).toBe(30);
    expect(computeGrowthPercent(8, 10)).toBe(-20);
  });
});

describe('ExploreService', () => {
  let service: ExploreService;
  const mockUserRepo = { query: jest.fn(), find: jest.fn() };
  const mockWorkRepo = {
    query: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExploreService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(Work), useValue: mockWorkRepo },
      ],
    }).compile();
    service = module.get(ExploreService);
  });

  const nearbyArgs = {
    latitude: 12.1149,
    longitude: -86.2362,
    radiusKm: 10,
    take: 30,
  };

  it('devuelve los cercanos en el orden de distancia con ubicación aproximada', async () => {
    mockUserRepo.query.mockResolvedValue([
      {
        professionalId: '2',
        distanceKm: 1.24,
        fromPrice: 400,
        isAvailableToday: true,
      },
      {
        professionalId: '1',
        distanceKm: 3.86,
        fromPrice: null,
        isAvailableToday: false,
      },
    ]);
    // El ORM los devuelve en otro orden: debe respetarse el de la distancia.
    mockUserRepo.find.mockResolvedValue([
      { id: '1', uuid: 'far', latitude: '12.14001', longitude: '-86.20002' },
      { id: '2', uuid: 'near', latitude: '12.12612', longitude: '-86.23188' },
    ]);

    const result = await service.findNearbyProfessionals(nearbyArgs);

    expect(result.map((item) => item.professional.uuid)).toEqual([
      'near',
      'far',
    ]);
    expect(result[0]).toMatchObject({
      distanceKm: 1.2,
      approxLatitude: 12.125,
      approxLongitude: -86.23,
      fromPrice: 400,
      isAvailableToday: true,
    });
  });

  it('un oficio inexistente no devuelve a todos: devuelve vacío', async () => {
    mockWorkRepo.findOne.mockResolvedValue(null);

    const result = await service.findNearbyProfessionals({
      ...nearbyArgs,
      workUuid: '7f1b7a7e-0000-4000-8000-000000000000',
    });

    expect(result).toEqual([]);
    expect(mockUserRepo.query).not.toHaveBeenCalled();
  });

  it('tendencias: solo oficios que crecen sobre una base real, de mayor a menor', async () => {
    mockWorkRepo.query.mockResolvedValue([
      { workId: '10', currentScore: 20, previousScore: 10 }, // +100%
      { workId: '11', currentScore: 12, previousScore: 10 }, // +20%
      { workId: '12', currentScore: 10, previousScore: 10 }, // 0%: no es tendencia
      { workId: '13', currentScore: 7, previousScore: 0 }, // sin base: no "+600%"
    ]);
    mockWorkRepo.find.mockResolvedValue([
      { id: '11', name: 'Fumigación' },
      { id: '10', name: 'Techos' },
    ]);

    const result = await service.findTrendingWorks({ limit: 5 });

    expect(result).toEqual([
      { work: { id: '10', name: 'Techos' }, growthPercent: 100 },
      { work: { id: '11', name: 'Fumigación' }, growthPercent: 20 },
    ]);
  });
});
