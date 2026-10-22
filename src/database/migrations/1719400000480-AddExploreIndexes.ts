import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Explorar:
 * - Mapa "cerca de usted": prefiltro por rectángulo de lat/long de los
 *   profesionales (antes de calcular la distancia exacta).
 * - Tendencias: visitas a servicios por fecha (ventanas de 7 días).
 */
export class AddExploreIndexes1719400000480 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_geo" ON "users" ("latitude", "longitude") WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_view_records_created_at" ON "view_records" ("created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_view_records_created_at"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_geo"`);
  }
}
