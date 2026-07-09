import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddServicePhoto1719400000350 implements MigrationInterface {
  name = 'AddServicePhoto1719400000350';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "photo" varchar(512);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services" DROP COLUMN IF EXISTS "photo";
    `);
  }
}
