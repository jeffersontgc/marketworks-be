import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserBlocksTable1719400000060 implements MigrationInterface {
  name = 'CreateUserBlocksTable1719400000060';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_blocks" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "blocker_id" bigint NOT NULL,
        "blocked_id" bigint NOT NULL,
        "reason" text,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      CREATE UNIQUE INDEX "idx_unique_user_block" ON "user_blocks" ("blocker_id", "blocked_id");
      ALTER TABLE "user_blocks" ADD CONSTRAINT "fk_blocks_blocker" FOREIGN KEY ("blocker_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "user_blocks" ADD CONSTRAINT "fk_blocks_blocked" FOREIGN KEY ("blocked_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_blocks" CASCADE;`);
  }
}
