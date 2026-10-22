/**
 * Prueba de carga del chat en tiempo real (socket.io, namespace /conversations).
 *
 * Simula N conversaciones activas a la vez: por cada una se conecta el cliente
 * y el profesional (2 sockets), ambos se unen a la sala y se escriben cada
 * `interval` ms. Mide conexión, ack del envío, latencia de entrega a la otra
 * parte, pérdidas y desconexiones, y consume /metrics del backend.
 *
 * SEGURIDAD DE DATOS: usa usuarios existentes SIN token push (cero
 * notificaciones a teléfonos), crea conversaciones propias de la prueba y al
 * terminar BORRA todo lo que creó (mensajes, adjuntos, notificaciones,
 * conversaciones). Si se corta a mitad, `--cleanup <runId>` limpia.
 *
 * Uso:
 *   yarn load:chat --conversations 100 --duration 60 --interval 3000
 *   yarn load:chat --cleanup <runId>
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client as PgClient } from 'pg';
import { sign } from 'jsonwebtoken';
import { io, type Socket } from 'socket.io-client';

interface LoadOptions {
  url: string;
  conversations: number;
  durationSeconds: number;
  intervalMs: number;
  rampBatchSize: number;
  ackTimeoutMs: number;
}

interface TestUser {
  id: string;
  uuid: string;
  email: string;
  role: string;
}

interface TestConversation {
  id: string;
  uuid: string;
  client: TestUser;
  professional: TestUser;
}

interface Participant {
  socket: Socket;
  user: TestUser;
  conversationUuid: string;
}

const RUNS_DIR = join(__dirname, '.runs');
const MESSAGE_TAG = '[loadtest]';
const DRAIN_MS = 4000;

const readFlag = (name: string, fallback: string): string => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1]
    ? process.argv[index + 1]
    : fallback;
};

const createPgClient = () =>
  new PgClient({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
  });

const percentile = (values: number[], ratio: number): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[
    Math.min(sorted.length - 1, Math.floor(ratio * sorted.length))
  ];
};

const summarize = (values: number[]) => ({
  count: values.length,
  p50: Math.round(percentile(values, 0.5)),
  p95: Math.round(percentile(values, 0.95)),
  p99: Math.round(percentile(values, 0.99)),
  max: Math.round(values.length ? Math.max(...values) : 0),
});

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// ─── Datos de prueba ──────────────────────────────────────────────────────────

const pickUsers = async (
  db: PgClient,
  role: string,
  limit: number,
): Promise<TestUser[]> => {
  const { rows } = await db.query<TestUser>(
    `SELECT u.id::text AS id, u.uuid, u.email, r.value AS role
       FROM users u JOIN roles r ON r.id = u.role_id
      WHERE r.value = $1 AND u."deletedAt" IS NULL AND u.ban_type = 'ACTIVE'
        AND u.expo_push_token IS NULL
      ORDER BY u.id LIMIT $2`,
    [role, limit],
  );
  return rows;
};

const createConversations = async (
  db: PgClient,
  count: number,
): Promise<TestConversation[]> => {
  const clients = await pickUsers(db, 'CLIENT', count);
  const professionals = await pickUsers(db, 'PROFESSIONAL', count);
  if (clients.length === 0 || professionals.length === 0) {
    throw new Error('No hay clientes/profesionales activos sin token push.');
  }
  const conversations: TestConversation[] = [];
  for (let i = 0; i < Math.min(count, clients.length); i++) {
    const client = clients[i];
    const professional = professionals[i % professionals.length];
    const uuid = randomUUID();
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO conversations (uuid, client_id, professional_id, type, is_closed)
       VALUES ($1, $2, $3, 'SERVICE', false) RETURNING id::text AS id`,
      [uuid, client.id, professional.id],
    );
    conversations.push({ id: rows[0].id, uuid, client, professional });
  }
  return conversations;
};

const cleanup = async (db: PgClient, conversationUuids: string[]) => {
  if (conversationUuids.length === 0) return;
  const ids = `(SELECT id FROM conversations WHERE uuid = ANY($1::uuid[]))`;
  await db.query(
    `DELETE FROM notifications WHERE redirect_uuid = ANY($1::uuid[])`,
    [conversationUuids],
  );
  await db.query(
    `DELETE FROM message_files WHERE message_id IN
       (SELECT id FROM messages WHERE conversation_id IN ${ids})`,
    [conversationUuids],
  );
  await db.query(`DELETE FROM messages WHERE conversation_id IN ${ids}`, [
    conversationUuids,
  ]);
  await db.query(`DELETE FROM conversations WHERE uuid = ANY($1::uuid[])`, [
    conversationUuids,
  ]);
};

// ─── Métricas del backend (/metrics de Prometheus) ────────────────────────────

const readBackendMetrics = async (url: string) => {
  try {
    const text = await (await fetch(`${url}/metrics`)).text();
    const pick = (name: string) => {
      const match = new RegExp(`^${name}(?:\\{[^}]*\\})? ([0-9.e+-]+)$`, 'm').exec(text);
      return match ? Number(match[1]) : null;
    };
    return {
      cpuSeconds: pick('mw_process_cpu_seconds_total'),
      heapUsedMb: (pick('mw_nodejs_heap_size_used_bytes') ?? 0) / 1024 / 1024,
      eventLoopLagMs: (pick('mw_nodejs_eventloop_lag_seconds') ?? 0) * 1000,
      eventLoopLagP99Ms: (pick('mw_nodejs_eventloop_lag_p99_seconds') ?? 0) * 1000,
      activeHandles: pick('mw_nodejs_active_handles_total'),
    };
  } catch {
    return null;
  }
};

// ─── Sockets ──────────────────────────────────────────────────────────────────

const tokenFor = (user: TestUser): string =>
  sign(
    { sub: user.uuid, email: user.email, role: user.role },
    process.env.JWT_SECRET as string,
    { expiresIn: '2h' },
  );

const connectParticipant = (
  options: LoadOptions,
  user: TestUser,
  conversationUuid: string,
): Promise<{ participant: Participant; connectMs: number }> =>
  new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const socket = io(`${options.url}/conversations`, {
      auth: { token: tokenFor(user) },
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(
      () => reject(new Error('timeout de conexión')),
      options.ackTimeoutMs,
    );
    socket.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.once('connect', () => {
      socket
        .timeout(options.ackTimeoutMs)
        .emitWithAck('join_conversation', { conversationUuid })
        .then((ack: { status?: string; message?: string }) => {
          clearTimeout(timer);
          if (ack?.status !== 'ok') {
            reject(new Error(ack?.message ?? 'join rechazado'));
            return;
          }
          resolve({
            participant: { socket, user, conversationUuid },
            connectMs: Date.now() - startedAt,
          });
        })
        .catch((error: Error) => {
          clearTimeout(timer);
          reject(error);
        });
    });
  });

// ─── Ejecución ────────────────────────────────────────────────────────────────

const run = async (options: LoadOptions) => {
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const db = createPgClient();
  await db.connect();

  console.log(`▶ Run ${runId}: creando ${options.conversations} conversaciones de prueba…`);
  const conversations = await createConversations(db, options.conversations);
  mkdirSync(RUNS_DIR, { recursive: true });
  const runFile = join(RUNS_DIR, `${runId}.json`);
  writeFileSync(runFile, JSON.stringify(conversations.map((c) => c.uuid)));

  const metricsBefore = await readBackendMetrics(options.url);
  const connectTimes: number[] = [];
  const connectErrors: string[] = [];
  const participants: Participant[] = [];

  // Ramp-up por lotes: simula usuarios entrando, no un pico instantáneo irreal.
  const pending = conversations.flatMap((conversation) => [
    { user: conversation.client, conversationUuid: conversation.uuid },
    { user: conversation.professional, conversationUuid: conversation.uuid },
  ]);
  for (let i = 0; i < pending.length; i += options.rampBatchSize) {
    const batch = pending.slice(i, i + options.rampBatchSize);
    const results = await Promise.allSettled(
      batch.map(({ user, conversationUuid }) =>
        connectParticipant(options, user, conversationUuid),
      ),
    );
    for (const result of results) {
      if (result.status === 'fulfilled') {
        participants.push(result.value.participant);
        connectTimes.push(result.value.connectMs);
      } else {
        connectErrors.push(String((result.reason as Error)?.message ?? result.reason));
      }
    }
  }
  console.log(`✔ Conectados ${participants.length}/${pending.length} sockets`);

  const ackLatencies: number[] = [];
  const deliveryLatencies: number[] = [];
  const sendErrors: Record<string, number> = {};
  let sentCount = 0;
  let ackedCount = 0;
  let disconnects = 0;

  for (const participant of participants) {
    participant.socket.on('disconnect', () => {
      disconnects += 1;
    });
    participant.socket.on(
      'new_message',
      (message: { messageText?: string; sender?: { uuid: string } }) => {
        if (message.sender?.uuid === participant.user.uuid) return;
        const sentAt = Number(message.messageText?.split(' ').pop());
        if (Number.isFinite(sentAt)) deliveryLatencies.push(Date.now() - sentAt);
      },
    );
  }

  const stopAt = Date.now() + options.durationSeconds * 1000;
  const senders = participants.map(async (participant) => {
    // Desfase inicial aleatorio para no sincronizar todos los envíos.
    await wait(Math.random() * options.intervalMs);
    let sequence = 0;
    while (Date.now() < stopAt && participant.socket.connected) {
      sequence += 1;
      const sentAt = Date.now();
      sentCount += 1;
      try {
        const ack: { status?: string; message?: string } = await participant.socket
          .timeout(options.ackTimeoutMs)
          .emitWithAck('send_message', {
            conversationUuid: participant.conversationUuid,
            messageType: 'TEXT',
            content: `${MESSAGE_TAG} ${runId} #${sequence} ${sentAt}`,
          });
        if (ack?.status === 'ok') {
          ackedCount += 1;
          ackLatencies.push(Date.now() - sentAt);
        } else {
          const key = ack?.message ?? 'error sin mensaje';
          sendErrors[key] = (sendErrors[key] ?? 0) + 1;
        }
      } catch {
        sendErrors['timeout de ack'] = (sendErrors['timeout de ack'] ?? 0) + 1;
      }
      participant.socket.emit('typing', {
        conversationUuid: participant.conversationUuid,
        isTyping: false,
      });
      await wait(options.intervalMs * (0.75 + Math.random() * 0.5));
    }
  });
  await Promise.all(senders);
  await wait(DRAIN_MS);
  const metricsAfter = await readBackendMetrics(options.url);

  for (const participant of participants) participant.socket.disconnect();

  const lostDeliveries = ackedCount - deliveryLatencies.length;
  const report = {
    runId,
    escenario: {
      conversaciones: conversations.length,
      sockets: pending.length,
      duracionSeg: options.durationSeconds,
      intervaloMs: options.intervalMs,
      mensajesPorSegundoObjetivo: Math.round((pending.length * 1000) / options.intervalMs),
    },
    conexion: {
      ok: participants.length,
      errores: connectErrors.length,
      erroresMuestra: [...new Set(connectErrors)].slice(0, 5),
      latenciaMs: summarize(connectTimes),
    },
    envio: {
      enviados: sentCount,
      confirmados: ackedCount,
      throughputMsgSeg: Math.round(ackedCount / options.durationSeconds),
      errores: sendErrors,
      ackLatenciaMs: summarize(ackLatencies),
    },
    entrega: {
      entregados: deliveryLatencies.length,
      perdidos: Math.max(0, lostDeliveries),
      latenciaMs: summarize(deliveryLatencies),
    },
    desconexiones: disconnects - participants.length, // las del cierre final no cuentan
    backend: {
      antes: metricsBefore,
      despues: metricsAfter,
      cpuSegUsados:
        metricsBefore?.cpuSeconds != null && metricsAfter?.cpuSeconds != null
          ? Number((metricsAfter.cpuSeconds - metricsBefore.cpuSeconds).toFixed(2))
          : null,
    },
  };
  console.log(JSON.stringify(report, null, 2));
  writeFileSync(join(RUNS_DIR, `${runId}.report.json`), JSON.stringify(report, null, 2));

  console.log('🧹 Limpiando datos de la prueba…');
  await cleanup(db, conversations.map((conversation) => conversation.uuid));
  rmSync(runFile, { force: true });
  await db.end();
  console.log('✔ Listo');
};

const runCleanupOnly = async (runId: string) => {
  const runFile = join(RUNS_DIR, `${runId}.json`);
  const uuids = JSON.parse(readFileSync(runFile, 'utf8')) as string[];
  const db = createPgClient();
  await db.connect();
  await cleanup(db, uuids);
  await db.end();
  rmSync(runFile, { force: true });
  console.log(`✔ Limpieza del run ${runId}: ${uuids.length} conversaciones`);
};

const main = async () => {
  const cleanupRunId = readFlag('cleanup', '');
  if (cleanupRunId) return runCleanupOnly(cleanupRunId);
  return run({
    url: readFlag('url', `http://localhost:${process.env.PORT ?? 3000}`),
    conversations: Number(readFlag('conversations', '50')),
    durationSeconds: Number(readFlag('duration', '30')),
    intervalMs: Number(readFlag('interval', '3000')),
    rampBatchSize: Number(readFlag('ramp', '50')),
    ackTimeoutMs: Number(readFlag('ack-timeout', '10000')),
  });
};

main().catch((error: unknown) => {
  console.error('✖ Prueba abortada:', error);
  process.exit(1);
});
