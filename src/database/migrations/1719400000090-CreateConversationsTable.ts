import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateConversationsTable1719400000090 implements MigrationInterface {
  name = 'CreateConversationsTable1719400000090';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "conversations" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "client_id" bigint NOT NULL,
        "professional_id" bigint NOT NULL,
        "booking_id" bigint UNIQUE NOT NULL,
        "is_closed" boolean NOT NULL DEFAULT false,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "conversations" ADD CONSTRAINT "fk_conversations_client" FOREIGN KEY ("client_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "conversations" ADD CONSTRAINT "fk_conversations_professional" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "conversations" ADD CONSTRAINT "fk_conversations_booking" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "conversations" CASCADE;`);
  }
}
