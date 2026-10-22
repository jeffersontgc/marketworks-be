import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reservas:
 * - Motivo de cancelación (quién, cuándo, motivo + nota) para mostrárselo a la
 *   contraparte.
 * - Índices del lado del CLIENTE: su lista filtra por client_id (+ estado) y
 *   ordena por fecha agendada; hasta ahora solo existían los del profesional.
 */
export class AddBookingCancellationAndClientIndexes1719400000460 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "booking_cancellation_reason" AS ENUM (
           'SCHEDULE_CONFLICT', 'FOUND_ANOTHER_PROFESSIONAL', 'NO_LONGER_NEEDED',
           'PRICE_DISAGREEMENT', 'NO_RESPONSE', 'OTHER'
         );
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings"
         ADD COLUMN IF NOT EXISTS "cancellation_reason" "booking_cancellation_reason",
         ADD COLUMN IF NOT EXISTS "cancellation_note" text,
         ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP,
         ADD COLUMN IF NOT EXISTS "cancelled_by_id" bigint`,
    );
    await queryRunner.query(
      `DO $$ BEGIN
         ALTER TABLE "bookings" ADD CONSTRAINT "fk_bookings_cancelled_by"
           FOREIGN KEY ("cancelled_by_id") REFERENCES "users" ("id") ON DELETE SET NULL;
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bookings_client_status" ON "bookings" ("client_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bookings_client_scheduled" ON "bookings" ("client_id", "scheduled_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_bookings_client_scheduled"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_bookings_client_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP CONSTRAINT IF EXISTS "fk_bookings_cancelled_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings"
         DROP COLUMN IF EXISTS "cancelled_by_id",
         DROP COLUMN IF EXISTS "cancelled_at",
         DROP COLUMN IF EXISTS "cancellation_note",
         DROP COLUMN IF EXISTS "cancellation_reason"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "booking_cancellation_reason"`,
    );
  }
}
