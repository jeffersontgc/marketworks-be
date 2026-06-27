import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsProfessionalFinancialsTable1719400000210 implements MigrationInterface {
  name = 'CreateAnalyticsProfessionalFinancialsTable1719400000210';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_professional_financials" (
        "id" bigserial PRIMARY KEY,
        "professional_id" bigint NOT NULL,
        "total_earned_nio" numeric(12,2) NOT NULL DEFAULT 0,
        "total_earned_usd" numeric(12,2) NOT NULL DEFAULT 0,
        "monthly_completed_jobs_count" int NOT NULL DEFAULT 0,
        "jobs_completed_count" int NOT NULL DEFAULT 0,
        "jobs_cancelled_count" int NOT NULL DEFAULT 0,
        "last_work_completed_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "analytics_professional_financials" ADD CONSTRAINT "fk_analytics_pro_fin_user" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_professional_financials" CASCADE;`);
  }
}
