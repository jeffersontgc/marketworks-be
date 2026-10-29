/**
 * Condición SQL de promoción vigente (hora del servidor) para un servicio con
 * alias `alias`. Única fuente: la usan la lista global de promos y las de
 * favoritos / cercanas.
 */
export const activePromoSql = (alias: string): string =>
  `${alias}.is_active = true AND ${alias}."deletedAt" IS NULL
   AND ${alias}.promo_enabled = true AND ${alias}.promo_price IS NOT NULL
   AND ${alias}.promo_start_at IS NOT NULL AND ${alias}.promo_end_at IS NOT NULL
   AND now() >= ${alias}.promo_start_at AND now() < ${alias}.promo_end_at`;

/** Descuento relativo (0-1) de la promo, para ordenar por "mayor descuento". */
export const promoDiscountRatioSql = (alias: string): string =>
  `((${alias}.base_price - ${alias}.promo_price) / NULLIF(${alias}.base_price, 0))`;
