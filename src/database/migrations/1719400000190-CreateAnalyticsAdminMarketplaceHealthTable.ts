import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsAdminMarketplaceHealthTable1719400000190 implements MigrationInterface {
  name = 'CreateAnalyticsAdminMarketplaceHealthTable1719400000190';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_admin_marketplace_health" (
        "id" bigserial PRIMARY KEY,
        "total_registered_users" int NOT NULL DEFAULT 0,
        "total_active_services" int NOT NULL DEFAULT 0,
        "total_chats_opened" int NOT NULL DEFAULT 0,
        "total_bookings_pending" int NOT NULL DEFAULT 0,
        "total_bookings_cancelled" int NOT NULL DEFAULT 0,
        "total_bookings_completed" int NOT NULL DEFAULT 0,
        "conversion_rate" numeric(5,2) NOT NULL DEFAULT 0,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_admin_marketplace_health" CASCADE;`);
  }
}
