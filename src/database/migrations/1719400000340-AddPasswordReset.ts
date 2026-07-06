import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPasswordReset1719400000340 implements MigrationInterface {
  name = 'AddPasswordReset1719400000340';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_reset_code" varchar(255);
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_reset_expires" timestamp;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "password_reset_code";
      ALTER TABLE "users" DROP COLUMN IF EXISTS "password_reset_expires";
    `);
  }
}
