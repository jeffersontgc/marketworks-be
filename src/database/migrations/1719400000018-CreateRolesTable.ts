import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRolesTable1719400000018 implements MigrationInterface {
  name = 'CreateRolesTable1719400000018';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "user_role" AS ENUM ('ADMIN', 'PROFESSIONAL', 'CLIENT');
      CREATE TABLE "roles" (
        "id" serial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "value" "user_role" UNIQUE NOT NULL,
        "name" varchar(50) NOT NULL,
        "status" boolean NOT NULL DEFAULT true
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "roles" CASCADE;`);
    await queryRunner.query(`DROP TYPE IF EXISTS "user_role";`);
  }
}
