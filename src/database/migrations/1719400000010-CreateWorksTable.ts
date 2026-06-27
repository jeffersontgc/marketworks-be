import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWorksTable1719400000010 implements MigrationInterface {
  name = 'CreateWorksTable1719400000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "works" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "name" varchar(255) UNIQUE NOT NULL,
        "description" text,
        "icon_url" varchar(512),
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_works_created_at" ON "works" ("createdAt");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "works" CASCADE;`);
  }
}
