/**
 * Verificación de punta a punta del chat contra el backend levantado y la DB
 * real: GraphQL → tiempo real, sala personal, rate limit, paginación del
 * historial, lista de conversaciones y vencimiento del JWT en el socket.
 * Crea una conversación de prueba y la borra al terminar.
 * Uso: yarn -s ts-node -T test/load/chat-features.check.ts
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

interface CheckResult {
  name: string;
  isOk: boolean;
  detail: string;
}

interface PageMessage {
  uuid: string;
  createdAt: string;
}

interface MessagePageResponse {
  conversation: {
    messagePage: { data: PageMessage[]; hasMore: boolean };
  };
}

const BASE_URL = `http://localhost:${process.env.PORT ?? 3000}`;
const STEP_TIMEOUT_MS = 10000;
const NOTIFICATION_DRAIN_MS = 1500;
const GRAPHQL_MESSAGES = 15;
const BURST_SIZE = 25;
const SEND_MESSAGE_LIMIT = 20;
const PAGE_SIZE = 10;
const SHORT_TOKEN_SECONDS = 2;

const results: CheckResult[] = [];
const record = (name: string, isOk: boolean, detail: string) =>
  results.push({ name, isOk, detail });

const withTimeout = <T>(promise: Promise<T>, step: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`timeout en: ${step}`)), STEP_TIMEOUT_MS),
    ),
  ]);

const signToken = (user: TestUser, expiresInSeconds?: number): string =>
  sign(
    { sub: user.uuid, email: user.email, role: user.role },
    process.env.JWT_SECRET as string,
    expiresInSeconds ? { expiresIn: expiresInSeconds } : undefined,
  );

const connectSocket = async (token: string): Promise<Socket> => {
  const socket = io(`${BASE_URL}/conversations`, {
    auth: { token },
    transports: ['websocket'],
  });
  await withTimeout(
    new Promise<void>((resolve) => socket.once('connect', () => resolve())),
    'conexión',
  );
  return socket;
};

const graphql = async <T>(
  token: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> => {
  const response = await fetch(`${BASE_URL}/graphql`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as {
    data?: T;
    errors?: { message: string }[];
  };
  if (body.errors?.length) throw new Error(body.errors[0].message);
  return body.data as T;
};

const SEND_MESSAGE = `mutation Send($input: CreateMessageInput!) {
  sendMessage(input: $input) { status uuid }
}`;
const MESSAGE_PAGE = `query Page($uuid: String!, $take: Int!, $beforeUuid: String) {
  conversation(uuid: $uuid) {
    messagePage(take: $take, beforeUuid: $beforeUuid) { data { uuid createdAt } hasMore }
  }
}`;
const MY_CONVERSATIONS = `query List($userUuid: String!) {
  conversations(userUuid: $userUuid, take: 50) {
    data { uuid lastMessagePreview lastMessageMine unreadCount }
  }
}`;

const waitForEvents = (socket: Socket, event: string, count: number) =>
  new Promise<number>((resolve) => {
    let received = 0;
    const timer = setTimeout(() => resolve(received), STEP_TIMEOUT_MS);
    socket.on(event, () => {
      received += 1;
      if (received === count) {
        clearTimeout(timer);
        resolve(received);
      }
    });
  });

const checkGraphqlRealtime = async (
  conversationUuid: string,
  client: TestUser,
  roomListener: Socket,
  personalListener: Socket,
) => {
  const inRoom = waitForEvents(roomListener, 'new_message', GRAPHQL_MESSAGES);
  const inPersonalRoom = waitForEvents(
    personalListener,
    'conversation_activity',
    GRAPHQL_MESSAGES,
  );
  const clientToken = signToken(client);
  for (let index = 0; index < GRAPHQL_MESSAGES; index += 1) {
    await graphql(clientToken, SEND_MESSAGE, {
      input: {
        conversationUuid,
        senderUuid: client.uuid,
        messageType: 'TEXT',
        content: `[loadtest] graphql #${index}`,
      },
    });
  }
  const roomCount = await inRoom;
  const personalCount = await inPersonalRoom;
  record(
    'GraphQL sendMessage llega en tiempo real a la sala',
    roomCount === GRAPHQL_MESSAGES,
    `${roomCount}/${GRAPHQL_MESSAGES} new_message`,
  );
  record(
    'Sala personal recibe la actividad sin unirse al hilo',
    personalCount === GRAPHQL_MESSAGES,
    `${personalCount}/${GRAPHQL_MESSAGES} conversation_activity`,
  );
};

const checkRateLimit = async (conversationUuid: string, sender: Socket) => {
  const acks = await Promise.all(
    Array.from({ length: BURST_SIZE }, (_, index) =>
      sender.emitWithAck('send_message', {
        conversationUuid,
        messageType: 'TEXT',
        content: `[loadtest] burst #${index}`,
      }) as Promise<{ status: string }>,
    ),
  );
  const accepted = acks.filter((ack) => ack.status === 'ok').length;
  record(
    `Rate limit: ${SEND_MESSAGE_LIMIT} por 10 s, el resto se rechaza`,
    accepted === SEND_MESSAGE_LIMIT,
    `${accepted} aceptados, ${BURST_SIZE - accepted} rechazados de ${BURST_SIZE}`,
  );
  return accepted;
};

const checkPagination = async (
  conversationUuid: string,
  client: TestUser,
  expectedTotal: number,
) => {
  const token = signToken(client);
  const collected: PageMessage[] = [];
  let beforeUuid: string | undefined;
  let pages = 0;
  for (;;) {
    const { conversation } = await graphql<MessagePageResponse>(
      token,
      MESSAGE_PAGE,
      { uuid: conversationUuid, take: PAGE_SIZE, beforeUuid },
    );
    pages += 1;
    collected.unshift(...conversation.messagePage.data);
    if (!conversation.messagePage.hasMore) break;
    beforeUuid = conversation.messagePage.data[0].uuid;
  }
  const uniqueCount = new Set(collected.map((message) => message.uuid)).size;
  const isChronological = collected.every(
    (message, index) =>
      index === 0 ||
      new Date(collected[index - 1].createdAt) <= new Date(message.createdAt),
  );
  record(
    'Paginación: historial completo, sin duplicados y en orden',
    collected.length === expectedTotal &&
      uniqueCount === expectedTotal &&
      isChronological,
    `${collected.length}/${expectedTotal} mensajes en ${pages} páginas de ${PAGE_SIZE}, únicos=${uniqueCount}, orden=${isChronological}`,
  );
};

const checkConversationList = async (
  conversationUuid: string,
  professional: TestUser,
  expectedUnread: number,
) => {
  const { conversations } = await graphql<{
    conversations: {
      data: {
        uuid: string;
        lastMessagePreview: string | null;
        lastMessageMine: boolean;
        unreadCount: number;
      }[];
    };
  }>(signToken(professional), MY_CONVERSATIONS, {
    userUuid: professional.uuid,
  });
  const row = conversations.data.find((item) => item.uuid === conversationUuid);
  record(
    'Lista: primera por actividad, preview y no leídos correctos',
    conversations.data[0]?.uuid === conversationUuid &&
      row?.unreadCount === expectedUnread &&
      row.lastMessageMine === false &&
      !!row.lastMessagePreview?.startsWith('[loadtest]'),
    `posición=${conversations.data.findIndex((item) => item.uuid === conversationUuid)}, unread=${row?.unreadCount}/${expectedUnread}, preview="${row?.lastMessagePreview}"`,
  );
};

const checkSessionExpiry = async (user: TestUser) => {
  const startedAt = Date.now();
  const socket = await connectSocket(signToken(user, SHORT_TOKEN_SECONDS));
  const outcome = await withTimeout(
    new Promise<{ isNotified: boolean; reason: string }>((resolve) => {
      let isNotified = false;
      socket.on('session_expired', () => {
        isNotified = true;
      });
      socket.on('disconnect', (reason) => resolve({ isNotified, reason }));
    }),
    'vencimiento del token',
  );
  const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  record(
    'JWT vencido: el servidor avisa y corta el socket',
    outcome.isNotified && outcome.reason === 'io server disconnect',
    `session_expired=${outcome.isNotified}, motivo=${outcome.reason}, a los ${elapsedSeconds} s`,
  );
};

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

  const sockets: Socket[] = [];
  try {
    const clientSocket = await connectSocket(signToken(client));
    const roomListener = await connectSocket(signToken(professional));
    const personalListener = await connectSocket(signToken(professional));
    sockets.push(clientSocket, roomListener, personalListener);
    await roomListener.emitWithAck('join_conversation', { conversationUuid });

    await checkGraphqlRealtime(
      conversationUuid,
      client,
      roomListener,
      personalListener,
    );
    const burstAccepted = await checkRateLimit(conversationUuid, clientSocket);
    const totalMessages = GRAPHQL_MESSAGES + burstAccepted;
    await checkPagination(conversationUuid, client, totalMessages);
    await checkConversationList(conversationUuid, professional, totalMessages);
    await checkSessionExpiry(client);
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    // Las notificaciones se guardan en segundo plano: esperarlas antes de borrar.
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

  results.forEach((result) =>
    console.log(`${result.isOk ? '✔' : '✖'} ${result.name} — ${result.detail}`),
  );
  if (results.some((result) => !result.isOk)) process.exit(1);
};

main().catch((error: unknown) => {
  console.error('✖', error);
  process.exit(1);
});
