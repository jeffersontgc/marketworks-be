import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Índices de rendimiento para consultas frecuentes a escala:
 * - bookings: filtrado/orden por profesional + estado / fecha agendada / creación.
 * - reviews: agregados de reputación por profesional.
 * - services: listado de servicios activos por profesional.
 */
export class AddPerformanceIndexes1719400000360 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bookings_professional_status" ON "bookings" ("professional_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bookings_professional_scheduled" ON "bookings" ("professional_id", "scheduled_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bookings_created_at" ON "bookings" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_reviews_professional" ON "reviews" ("professional_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_services_professional_active" ON "services" ("professional_id", "is_active")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_services_professional_active"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_reviews_professional"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_bookings_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_bookings_professional_scheduled"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_bookings_professional_status"`);
  }
}
