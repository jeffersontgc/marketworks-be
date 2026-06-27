import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsAdminSubscriptionsKpisTable1719400000200 implements MigrationInterface {
  name = 'CreateAnalyticsAdminSubscriptionsKpisTable1719400000200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_admin_subscriptions_kpis" (
        "id" bigserial PRIMARY KEY,
        "total_active_subscribers" int NOT NULL DEFAULT 0,
        "total_past_due_subscribers" int NOT NULL DEFAULT 0,
        "total_cancelled_subscribers" int NOT NULL DEFAULT 0,
        "monthly_recurring_revenue" numeric(12,2) NOT NULL DEFAULT 0,
        "total_collected_usd" numeric(12,2) NOT NULL DEFAULT 0,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_admin_subscriptions_kpis" CASCADE;`);
  }
}
