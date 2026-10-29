import { DayOfWeek } from '../utils/enums';
import { NICARAGUA_TIMEZONE } from '../utils/constants';
import {
  APPROX_COORDINATE_STEP,
  EARTH_RADIUS_KM,
  KM_PER_DEGREE_LATITUDE,
} from './explore.constants';

/** Coordenada redondeada a ~550 m (ubicación pública aproximada). */
export const approximateCoordinate = (coordinate: number): number =>
  Number(
    (
      Math.round(coordinate / APPROX_COORDINATE_STEP) * APPROX_COORDINATE_STEP
    ).toFixed(4),
  );

/** Distancia con un decimal (lo que se muestra: "1.2 km"). */
export const roundDistanceKm = (distanceKm: number): number =>
  Math.round(distanceKm * 10) / 10;

/**
 * Medio ancho, en grados, del rectángulo que contiene el círculo de búsqueda.
 * Prefiltra con índice antes de calcular la distancia exacta.
 */
export const boundingBoxDeltas = (
  latitude: number,
  radiusKm: number,
): { latitudeDelta: number; longitudeDelta: number } => {
  const latitudeDelta = radiusKm / KM_PER_DEGREE_LATITUDE;
  const cosine = Math.max(Math.cos((latitude * Math.PI) / 180), 0.01);
  return { latitudeDelta, longitudeDelta: latitudeDelta / cosine };
};

/** Expresión SQL de distancia haversine (km) desde el punto `$1, $2`. */
export const haversineDistanceSql = (
  latitudeColumn: string,
  longitudeColumn: string,
): string =>
  `(${EARTH_RADIUS_KM} * 2 * ASIN(LEAST(1, SQRT(
     POWER(SIN(RADIANS(${latitudeColumn} - $1::float8) / 2), 2)
     + COS(RADIANS($1::float8)) * COS(RADIANS(${latitudeColumn}))
       * POWER(SIN(RADIANS(${longitudeColumn} - $2::float8) / 2), 2)))))`;

/**
 * Condición SQL: el profesional (`professionalIdColumn`) cubre el punto
 * `$1, $2` (cobertura total o el punto dentro del radio de alguna zona).
 */
export const coversPointSql = (professionalIdColumn: string): string =>
  `EXISTS (
     SELECT 1 FROM professional_coverages pc
      WHERE pc.professional_id = ${professionalIdColumn} AND pc."deletedAt" IS NULL
        AND (pc.all_coverage OR (
          pc.latitude IS NOT NULL AND pc.longitude IS NOT NULL AND pc.radius_km IS NOT NULL
          AND ${haversineDistanceSql('pc.latitude', 'pc.longitude')} <= pc.radius_km))
   )`;

/** Día de la semana de hoy en Nicaragua (los horarios se publican en hora local). */
export const currentDayOfWeek = (now: Date = new Date()): DayOfWeek =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: NICARAGUA_TIMEZONE,
    weekday: 'long',
  })
    .format(now)
    .toUpperCase() as DayOfWeek;

/** Crecimiento % de la ventana actual sobre la anterior (la anterior debe ser > 0). */
export const computeGrowthPercent = (
  currentScore: number,
  previousScore: number,
): number => Math.round(((currentScore - previousScore) / previousScore) * 100);
