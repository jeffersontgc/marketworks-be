import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserLocation1719400000270 implements MigrationInterface {
  name = 'AddUserLocation1719400000270';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "latitude" numeric(10,7);
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "longitude" numeric(10,7);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "latitude";
      ALTER TABLE "users" DROP COLUMN IF EXISTS "longitude";
    `);
  }
}
