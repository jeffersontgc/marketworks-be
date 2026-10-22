/** Cupo de un evento de socket: `limit` eventos por ventana de `windowMs`. */
export interface SocketRateRule {
  limit: number;
  windowMs: number;
}

export interface SocketRateWindow {
  startedAt: number;
  count: number;
}

/**
 * Cupos por socket. Holgados para una persona escribiendo (el "escribiendo"
 * ya llega con throttle de 2 s desde la app); cortan scripts y bucles.
 */
export const SOCKET_RATE_RULES = {
  send_message: { limit: 20, windowMs: 10_000 },
  typing: { limit: 30, windowMs: 10_000 },
  join_conversation: { limit: 30, windowMs: 10_000 },
  read_conversation: { limit: 30, windowMs: 10_000 },
} satisfies Record<string, SocketRateRule>;

export type RateLimitedSocketEvent = keyof typeof SOCKET_RATE_RULES;

/**
 * Ventana fija por evento: devuelve `false` si el socket ya agotó su cupo.
 * Muta `windows` (vive en `socket.data`, uno por conexión).
 */
export const consumeSocketQuota = (
  windows: Map<RateLimitedSocketEvent, SocketRateWindow>,
  event: RateLimitedSocketEvent,
  now: number = Date.now(),
): boolean => {
  const rule = SOCKET_RATE_RULES[event];
  const current = windows.get(event);
  if (!current || now - current.startedAt >= rule.windowMs) {
    windows.set(event, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= rule.limit) return false;
  current.count += 1;
  return true;
};
