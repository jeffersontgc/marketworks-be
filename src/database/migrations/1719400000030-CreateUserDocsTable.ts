import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserDocsTable1719400000030 implements MigrationInterface {
  name = 'CreateUserDocsTable1719400000030';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_docs" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "user_id" bigint NOT NULL,
        "document_type" varchar(100) NOT NULL,
        "file_url" varchar(512) NOT NULL,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_user_docs_user" ON "user_docs" ("user_id");
      ALTER TABLE "user_docs" ADD CONSTRAINT "fk_user_docs_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_docs" CASCADE;`);
  }
}
