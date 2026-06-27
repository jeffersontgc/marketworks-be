import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsAdminSecurityAuditsTable1719400000180 implements MigrationInterface {
  name = 'CreateAnalyticsAdminSecurityAuditsTable1719400000180';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_admin_security_audits" (
        "id" bigserial PRIMARY KEY,
        "user_id" bigint NOT NULL,
        "user_full_name" varchar(255) NOT NULL,
        "user_email" varchar(255) NOT NULL,
        "accumulated_reports" int NOT NULL DEFAULT 0,
        "last_report_reason" "report_reason",
        "last_report_status" "report_status",
        "current_ban_status" "ban_status" NOT NULL DEFAULT 'ACTIVE',
        "ban_until" timestamp,
        "ban_reason" text,
        "last_incident_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "analytics_admin_security_audits" ADD CONSTRAINT "fk_analytics_admin_sec_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_admin_security_audits" CASCADE;`);
  }
}
