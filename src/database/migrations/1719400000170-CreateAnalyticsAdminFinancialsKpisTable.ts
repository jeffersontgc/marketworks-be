import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsAdminFinancialsKpisTable1719400000170 implements MigrationInterface {
  name = 'CreateAnalyticsAdminFinancialsKpisTable1719400000170';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_admin_financials_kpis" (
        "id" bigserial PRIMARY KEY,
        "work_type_id" bigint,
        "work_name" varchar(255),
        "total_revenue_nio" numeric(12,2) NOT NULL DEFAULT 0,
        "total_revenue_usd" numeric(12,2) NOT NULL DEFAULT 0,
        "average_booking_price" numeric(10,2) NOT NULL DEFAULT 0,
        "total_completed_jobs" int NOT NULL DEFAULT 0,
        "last_transaction_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "analytics_admin_financials_kpis" ADD CONSTRAINT "fk_analytics_admin_fin_work" FOREIGN KEY ("work_type_id") REFERENCES "works" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_admin_financials_kpis" CASCADE;`);
  }
}
