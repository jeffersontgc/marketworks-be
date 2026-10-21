/**
 * Helpers puros de ordenamiento de servicios. Las columnas `bigint` llegan de
 * Postgres como string, así que toda comparación de ids se hace con `String()`.
 */

interface ServiceWithProfessional {
  id: number | string;
  professionalId: number | string;
}

/**
 * "Aparece primero": servicios de profesionales con suscripción activa al
 * inicio. Orden estable: dentro de cada grupo se conserva el orden recibido.
 */
export const sortActiveSubscribersFirst = <T extends ServiceWithProfessional>(
  services: T[],
  activeSubscriberIds: Set<string>,
): T[] => {
  const subscriberRank = (service: T) =>
    activeSubscriberIds.has(String(service.professionalId)) ? 0 : 1;
  return [...services].sort(
    (first, second) => subscriberRank(first) - subscriberRank(second),
  );
};

/** Reordena `rows` según `orderedIds` (descarta ids que no se encontraron). */
export const orderByIds = <T extends { id: number | string }>(
  rows: T[],
  orderedIds: (number | string)[],
): T[] => {
  const rowsById = new Map(rows.map((row) => [String(row.id), row]));
  return orderedIds
    .map((id) => rowsById.get(String(id)))
    .filter((row): row is T => row !== undefined);
};

/** Cantidad de profesionales distintos entre los servicios. */
export const countDistinctProfessionals = (
  services: ServiceWithProfessional[],
): number =>
  new Set(services.map((service) => String(service.professionalId))).size;
