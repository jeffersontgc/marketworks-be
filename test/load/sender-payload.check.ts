/**
 * Verificación puntual: qué campos del remitente viajan en `new_message` hacia
 * la OTRA parte. Crea una conversación de prueba y la borra al terminar.
 * Uso: yarn -s ts-node -T test/load/sender-payload.check.ts
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { sign } from 'jsonwebtoken';
import { io, type Socket } from 'socket.io-client';

interface TestUser {
  id: string;
  uuid: string;
  email: string;
  role: string;
}

const SENSITIVE_FIELDS = [
  'password',
  'passwordResetCode',
  'passwordResetExpires',
  'email',
  'phone',
  'latitude',
  'longitude',
  'googleId',
  'expoPushToken',
  'banReason',
];
const STEP_TIMEOUT_MS = 10000;

const withTimeout = <T>(promise: Promise<T>, step: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`timeout en: ${step}`)), STEP_TIMEOUT_MS),
    ),
  ]);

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

  const connect = (user: TestUser): Socket =>
    io(`http://localhost:${process.env.PORT ?? 3000}/conversations`, {
      auth: {
        token: sign(
          { sub: user.uuid, email: user.email, role: user.role },
          process.env.JWT_SECRET as string,
        ),
      },
      transports: ['websocket'],
    });
  const sender = connect(client);
  const receiver = connect(professional);

  try {
    await withTimeout(
      Promise.all(
        [sender, receiver].map(
          (socket) =>
            new Promise<void>((resolve) => socket.once('connect', () => resolve())),
        ),
      ),
      'conexión',
    );
    await withTimeout(
      receiver.emitWithAck('join_conversation', { conversationUuid }),
      'join receptor',
    );
    const received = new Promise<Record<string, unknown>>((resolve) =>
      receiver.once('new_message', resolve),
    );
    await withTimeout(
      sender.emitWithAck('send_message', {
        conversationUuid,
        messageType: 'TEXT',
        content: '[loadtest] check',
      }),
      'envío',
    );
    const message = await withTimeout(received, 'recepción');
    const senderPayload = (message.sender ?? {}) as Record<string, unknown>;
    console.log('Campos del remitente recibidos:', Object.keys(senderPayload).join(', '));
    const leaked = SENSITIVE_FIELDS.filter((field) => senderPayload[field] != null);
    console.log(
      'SENSIBLES CON VALOR:',
      leaked.length
        ? leaked
            .map((field) => (field === 'password' ? 'password=<hash bcrypt>' : field))
            .join(', ')
        : 'ninguno',
    );
  } finally {
    sender.disconnect();
    receiver.disconnect();
    await db.query(`DELETE FROM notifications WHERE redirect_uuid = $1`, [conversationUuid]);
    await db.query(
      `DELETE FROM messages WHERE conversation_id = (SELECT id FROM conversations WHERE uuid = $1)`,
      [conversationUuid],
    );
    await db.query(`DELETE FROM conversations WHERE uuid = $1`, [conversationUuid]);
    await db.end();
  }
};

main().catch((error: unknown) => {
  console.error('✖', error);
  process.exit(1);
});
