import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMessageFilesTable1719400000110 implements MigrationInterface {
  name = 'CreateMessageFilesTable1719400000110';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "message_files" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "message_id" bigint NOT NULL,
        "file_url" varchar(512) NOT NULL,
        "file_type" varchar(100) NOT NULL,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "message_files" ADD CONSTRAINT "fk_message_files_message" FOREIGN KEY ("message_id") REFERENCES "messages" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "message_files" CASCADE;`);
  }
}
