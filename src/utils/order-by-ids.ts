/**
 * Reordena `rows` según `orderedIds` (descarta ids que no se encontraron).
 * Las columnas `bigint` llegan de Postgres como string: se compara con `String()`.
 * Patrón típico: 1) consultar ids ya ordenados/paginados, 2) cargar esas filas
 * con sus relaciones vía `In(ids)` (que no respeta orden), 3) reordenar aquí.
 */
export const orderByIds = <T extends { id: number | string }>(
  rows: T[],
  orderedIds: (number | string)[],
): T[] => {
  const rowsById = new Map(rows.map((row) => [String(row.id), row]));
  return orderedIds
    .map((id) => rowsById.get(String(id)))
    .filter((row): row is T => row !== undefined);
};
