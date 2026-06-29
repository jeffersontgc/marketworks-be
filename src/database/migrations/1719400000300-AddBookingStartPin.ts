import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBookingStartPin1719400000300 implements MigrationInterface {
  name = 'AddBookingStartPin1719400000300';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "start_pin" varchar(6);
      ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "started_at" timestamp;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bookings" DROP COLUMN IF EXISTS "start_pin";
      ALTER TABLE "bookings" DROP COLUMN IF EXISTS "started_at";
    `);
  }
}
