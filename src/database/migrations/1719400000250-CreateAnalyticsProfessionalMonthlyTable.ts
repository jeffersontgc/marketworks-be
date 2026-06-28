import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsProfessionalMonthlyTable1719400000250 implements MigrationInterface {
  name = 'CreateAnalyticsProfessionalMonthlyTable1719400000250';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_professional_monthly" (
        "id" bigserial PRIMARY KEY,
        "professional_id" bigint NOT NULL,
        "year" int NOT NULL,
        "month" int NOT NULL,
        "earned_nio" numeric(12,2) NOT NULL DEFAULT 0,
        "jobs_completed_count" int NOT NULL DEFAULT 0,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "uq_analytics_pro_monthly_period" UNIQUE ("professional_id", "year", "month")
      );
      ALTER TABLE "analytics_professional_monthly" ADD CONSTRAINT "fk_analytics_pro_monthly_user" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_professional_monthly" CASCADE;`);
  }
}
