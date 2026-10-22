/**
 * Verifica que los eventos del chat cruzan instancias vía Redis: levanta una
 * "segunda instancia" mínima de socket.io con el mismo adaptador, conecta ahí
 * al profesional y le envía un mensaje por el backend real. Si el adaptador
 * funciona, `conversation_activity` llega a un socket que el backend no tiene.
 * Uso: yarn -s ts-node -T test/load/redis-adapter.check.ts
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from 'pg';
import Redis from 'ioredis';
import { sign } from 'jsonwebtoken';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { io } from 'socket.io-client';

interface TestUser {
  id: string;
  uuid: string;
  email: string;
  role: string;
}

const BACKEND_URL = `http://localhost:${process.env.PORT ?? 3000}`;
const EVENT_TIMEOUT_MS = 10000;
const NOTIFICATION_DRAIN_MS = 1500;

const main = async () => {
  const db = new Client({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
  });
  await db.connect();
  const pickUser = async (role: string): Promise<TestUser> =>
    (
      await db.query<TestUser>(
        `SELECT u.id::text AS id, u.uuid, u.email, r.value AS role
           FROM users u JOIN roles r ON r.id = u.role_id
          WHERE r.value = $1 AND u.expo_push_token IS NULL LIMIT 1`,
        [role],
      )
    ).rows[0];
  const client = await pickUser('CLIENT');
  const professional = await pickUser('PROFESSIONAL');
  const conversationUuid = randomUUID();
  await db.query(
    `INSERT INTO conversations (uuid, client_id, professional_id, type, is_closed)
     VALUES ($1, $2, $3, 'SERVICE', false)`,
    [conversationUuid, client.id, professional.id],
  );

  const publisher = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
    password: process.env.REDIS_PASSWORD || undefined,
  });
  const subscriber = publisher.duplicate();
  const httpServer = createServer();
  const secondInstance = new Server(httpServer, {
    adapter: createAdapter(publisher, subscriber),
  });
  // Misma sala personal que usa el gateway: `user:<uuid>`.
  secondInstance
    .of('/conversations')
    .on('connection', (socket) => void socket.join(`user:${professional.uuid}`));
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address() as AddressInfo;
  const remoteSocket = io(`http://localhost:${port}/conversations`, {
    transports: ['websocket'],
  });

  try {
    await new Promise<void>((resolve) =>
      remoteSocket.once('connect', () => resolve()),
    );
    const received = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), EVENT_TIMEOUT_MS);
      remoteSocket.once('conversation_activity', () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
    const token = sign(
      { sub: client.uuid, email: client.email, role: client.role },
      process.env.JWT_SECRET as string,
    );
    const response = await fetch(`${BACKEND_URL}/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query: `mutation Send($input: CreateMessageInput!) { sendMessage(input: $input) { status } }`,
        variables: {
          input: {
            conversationUuid,
            senderUuid: client.uuid,
            messageType: 'TEXT',
            content: '[loadtest] redis adapter',
          },
        },
      }),
    });
    if (!response.ok) throw new Error(`GraphQL respondió ${response.status}`);
    const isDelivered = await received;
    console.log(
      `${isDelivered ? '✔' : '✖'} Evento emitido por el backend llegó a un socket de otra instancia (puerto ${port})`,
    );
    if (!isDelivered) process.exitCode = 1;
  } finally {
    remoteSocket.disconnect();
    await secondInstance.close();
    publisher.disconnect();
    subscriber.disconnect();
    await new Promise((resolve) => setTimeout(resolve, NOTIFICATION_DRAIN_MS));
    await db.query(`DELETE FROM notifications WHERE redirect_uuid = $1`, [
      conversationUuid,
    ]);
    await db.query(
      `DELETE FROM messages WHERE conversation_id = (SELECT id FROM conversations WHERE uuid = $1)`,
      [conversationUuid],
    );
    await db.query(`DELETE FROM conversations WHERE uuid = $1`, [
      conversationUuid,
    ]);
    await db.end();
  }
};

main().catch((error: unknown) => {
  console.error('✖', error);
  process.exit(1);
});
