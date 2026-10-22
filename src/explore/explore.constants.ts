/** Radio de búsqueda "cerca de usted" (km). */
export const DEFAULT_NEARBY_RADIUS_KM = 5;
export const MAX_NEARBY_RADIUS_KM = 50;

/** Profesionales por consulta del mapa. */
export const DEFAULT_NEARBY_RESULTS = 30;
export const MAX_NEARBY_RESULTS = 50;

/**
 * Paso de redondeo de la ubicación pública del profesional (~550 m): el mapa
 * muestra el barrio, nunca la dirección exacta.
 */
export const APPROX_COORDINATE_STEP = 0.005;

export const EARTH_RADIUS_KM = 6371;
export const KM_PER_DEGREE_LATITUDE = 111.32;

/** Tendencias: ventana actual vs la anterior, del mismo largo (días). */
export const TREND_WINDOW_DAYS = 7;
/** Una reserva pesa más que una visita al servicio. */
export const TREND_BOOKING_WEIGHT = 3;
export const TREND_VIEW_WEIGHT = 1;
/** Volumen mínimo de la semana actual: evita "+300%" con 1 visita. */
export const TREND_MIN_CURRENT_SCORE = 5;
/** Sin base la semana anterior no hay "crecimiento" que mostrar (sería +600%). */
export const TREND_MIN_PREVIOUS_SCORE = 3;
export const TREND_MIN_GROWTH_PERCENT = 15;
export const DEFAULT_TRENDING_LIMIT = 5;
export const MAX_TRENDING_LIMIT = 10;
