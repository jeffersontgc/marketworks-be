import {
  countDistinctProfessionals,
  sortActiveSubscribersFirst,
} from '../services/services-ranking.helpers';
import { orderByIds } from '../../utils/order-by-ids';

describe('services-ranking.helpers', () => {
  describe('sortActiveSubscribersFirst', () => {
    it('pone primero a los suscriptores aunque los ids lleguen como string (bigint de Postgres)', () => {
      // Regresión: el Set era de number y professionalId llega como string → nunca coincidía.
      const services = [
        { id: '1', professionalId: '10' },
        { id: '2', professionalId: '20' },
        { id: '3', professionalId: '10' },
        { id: '4', professionalId: '30' },
      ];

      const sorted = sortActiveSubscribersFirst(
        services,
        new Set(['20', '30']),
      );

      expect(sorted.map((service) => service.id)).toEqual(['2', '4', '1', '3']);
    });

    it('conserva el orden original dentro de cada grupo y no muta la entrada', () => {
      const services = [
        { id: 1, professionalId: 1 },
        { id: 2, professionalId: 2 },
        { id: 3, professionalId: 3 },
      ];

      const sorted = sortActiveSubscribersFirst(services, new Set<string>());

      expect(sorted.map((service) => service.id)).toEqual([1, 2, 3]);
      expect(sorted).not.toBe(services);
    });
  });

  describe('orderByIds', () => {
    it('respeta el orden pedido, compara ids como string y descarta los faltantes', () => {
      const rows = [{ id: '7' }, { id: '5' }, { id: '9' }];

      expect(orderByIds(rows, [9, 5, 404, 7])).toEqual([
        { id: '9' },
        { id: '5' },
        { id: '7' },
      ]);
    });
  });

  describe('countDistinctProfessionals', () => {
    it('cuenta profesionales únicos entre todos los servicios', () => {
      const services = [
        { id: 1, professionalId: '10' },
        { id: 2, professionalId: 10 },
        { id: 3, professionalId: '20' },
      ];

      expect(countDistinctProfessionals(services)).toBe(2);
    });
  });
});
