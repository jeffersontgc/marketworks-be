import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Chat: `messages` solo tenía índices en id/uuid, así que abrir un hilo,
 * contar ofertas, marcar leídos y armar la lista de conversaciones recorrían
 * la tabla entera (crece con cada mensaje).
 * - Hilo ordenado por fecha y no leídos por conversación.
 * - Ofertas por estado (índice parcial: solo filas OFFER).
 * - Adjuntos por mensaje y conversaciones por participante.
 */
export class AddChatIndexes1719400000470 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_messages_conversation_created" ON "messages" ("conversation_id", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_messages_conversation_unread" ON "messages" ("conversation_id", "sender_id") WHERE "is_read" = false`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_messages_conversation_offer_status" ON "messages" ("conversation_id", "offer_status") WHERE "type" = 'OFFER'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_message_files_message" ON "message_files" ("message_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_conversations_client" ON "conversations" ("client_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_conversations_professional" ON "conversations" ("professional_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_conversations_professional"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_conversations_client"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_message_files_message"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_messages_conversation_offer_status"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_messages_conversation_unread"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_messages_conversation_created"`,
    );
  }
}
