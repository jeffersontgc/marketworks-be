import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceCoveragesTable1719400000280 implements MigrationInterface {
  name = 'CreateServiceCoveragesTable1719400000280';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "service_coverages" (
        "service_id" bigint NOT NULL,
        "coverage_id" bigint NOT NULL,
        CONSTRAINT "pk_service_coverages" PRIMARY KEY ("service_id", "coverage_id")
      );
      CREATE INDEX "idx_service_coverages_service" ON "service_coverages" ("service_id");
      CREATE INDEX "idx_service_coverages_coverage" ON "service_coverages" ("coverage_id");
      ALTER TABLE "service_coverages" ADD CONSTRAINT "fk_service_coverages_service" FOREIGN KEY ("service_id") REFERENCES "services" ("id") ON DELETE CASCADE;
      ALTER TABLE "service_coverages" ADD CONSTRAINT "fk_service_coverages_coverage" FOREIGN KEY ("coverage_id") REFERENCES "professional_coverages" ("id") ON DELETE CASCADE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "service_coverages" CASCADE;`,
    );
  }
}
