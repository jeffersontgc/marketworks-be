import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMessagesTable1719400000100 implements MigrationInterface {
  name = 'CreateMessagesTable1719400000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "conversation_id" bigint NOT NULL,
        "sender_id" bigint NOT NULL,
        "type" "message_type" NOT NULL DEFAULT 'TEXT',
        "message_text" text,
        "offer_amount" numeric(10,2),
        "offer_currency" varchar(3) DEFAULT 'NIO',
        "offer_status" "offer_status",
        "is_read" boolean NOT NULL DEFAULT false,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "messages" ADD CONSTRAINT "fk_messages_conversation" FOREIGN KEY ("conversation_id") REFERENCES "conversations" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "messages" ADD CONSTRAINT "fk_messages_sender" FOREIGN KEY ("sender_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "messages" CASCADE;`);
  }
}
