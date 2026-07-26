import DataLoader = require('dataloader');
import { DataSource } from 'typeorm';

export interface RatingSummary {
  avgRating: number;
  reviewsCount: number;
}

/**
 * DataLoader por-request que batchea el resumen de reputación (promedio + conteo
 * de reseñas) por profesional. Evita el N+1 de los `@ResolveField` `rating` /
 * `reviewsCount` cuando se listan muchos usuarios (búsqueda, populares, etc.):
 * una sola consulta agregada por request en vez de una por usuario.
 */
export const createRatingLoader = (dataSource: DataSource) =>
  new DataLoader<number, RatingSummary>(async (ids) => {
    const rows: { professional_id: string; avg: number; count: number }[] =
      await dataSource.query(
        `SELECT professional_id,
                COALESCE(AVG(rating), 0)::float AS avg,
                COUNT(*)::int AS count
           FROM reviews
          WHERE professional_id = ANY($1::bigint[]) AND "deletedAt" IS NULL
          GROUP BY professional_id`,
        [ids as number[]],
      );
    const byId = new Map(
      rows.map((r) => [
        Number(r.professional_id),
        {
          avgRating: Math.round(Number(r.avg) * 10) / 10,
          reviewsCount: Number(r.count),
        },
      ]),
    );
    return ids.map((id) => byId.get(id) ?? { avgRating: 0, reviewsCount: 0 });
  });

export interface GraphQLLoaders {
  ratingSummary: ReturnType<typeof createRatingLoader>;
}

/** Crea los DataLoaders para un request GraphQL (se inyecta en el `context`). */
export const createLoaders = (dataSource: DataSource): GraphQLLoaders => ({
  ratingSummary: createRatingLoader(dataSource),
});
