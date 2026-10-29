import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  PromotionsService,
  getDiscountPercent,
} from '../services/promotions.service';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';

describe('getDiscountPercent', () => {
  it('redondea el descuento a partir del precio base y el de promo', () => {
    expect(
      getDiscountPercent({ basePrice: 1500, promoPrice: 1050 } as Service),
    ).toBe(30);
  });

  it('sin precio base no inventa un descuento', () => {
    expect(
      getDiscountPercent({ basePrice: undefined, promoPrice: 500 } as Service),
    ).toBe(0);
  });
});

describe('PromotionsService', () => {
  let service: PromotionsService;
  const mockServiceRepo = { query: jest.fn(), find: jest.fn() };
  const mockUserRepo = { findOne: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromotionsService,
        { provide: getRepositoryToken(Service), useValue: mockServiceRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();
    service = module.get(PromotionsService);
  });

  it('cercanas: respeta el orden de la consulta (distancia) y redondea los km', async () => {
    mockServiceRepo.query.mockResolvedValue([
      { serviceId: '20', distanceKm: 1.24 },
      { serviceId: '10', distanceKm: 4.86 },
    ]);
    // El ORM los devuelve en otro orden.
    mockServiceRepo.find.mockResolvedValue([
      { id: '10', uuid: 'far', basePrice: 1000, promoPrice: 700 },
      { id: '20', uuid: 'near', basePrice: 600, promoPrice: 450 },
    ]);

    const result = await service.findNearby({
      latitude: 12.1149,
      longitude: -86.2362,
      radiusKm: 10,
      take: 30,
    });

    expect(result.map((item) => item.service.uuid)).toEqual(['near', 'far']);
    expect(result[0]).toMatchObject({ distanceKm: 1.2, discountPercent: 25 });
  });

  it('favoritas: un usuario inexistente no ve promos de nadie', async () => {
    mockUserRepo.findOne.mockResolvedValue(null);

    const result = await service.findFavorites('no-existe', { take: 30 });

    expect(result).toEqual([]);
    expect(mockServiceRepo.query).not.toHaveBeenCalled();
  });

  it('favoritas sin punto del cliente: la distancia queda en null', async () => {
    mockUserRepo.findOne.mockResolvedValue({ id: '602' });
    mockServiceRepo.query.mockResolvedValue([
      { serviceId: '261', distanceKm: null },
    ]);
    mockServiceRepo.find.mockResolvedValue([
      { id: '261', uuid: 'fav', basePrice: 1000, promoPrice: 800 },
    ]);

    const result = await service.findFavorites('user-uuid', { take: 30 });

    expect(result[0]).toMatchObject({ distanceKm: null, discountPercent: 20 });
    expect(mockServiceRepo.query).toHaveBeenCalledWith(expect.any(String), [
      null,
      null,
      '602',
      30,
    ]);
  });
});
