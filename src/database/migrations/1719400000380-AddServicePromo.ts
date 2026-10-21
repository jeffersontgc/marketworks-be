import { MigrationInterface, QueryRunner } from 'typeorm';

/** Promoción (precio temporal) en servicios. */
export class AddServicePromo1719400000380 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_enabled" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_price" numeric(10,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_start_at" timestamp`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_end_at" timestamp`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_notified_at" timestamp`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_notified_at"`);
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_end_at"`);
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_start_at"`);
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_price"`);
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_enabled"`);
  }
}
