import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserReportsTable1719400000140 implements MigrationInterface {
  name = 'CreateUserReportsTable1719400000140';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_reports" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "reporter_id" bigint NOT NULL,
        "reported_id" bigint NOT NULL,
        "booking_id" bigint,
        "reason" "report_reason" NOT NULL,
        "description" text NOT NULL,
        "status" "report_status" NOT NULL DEFAULT 'PENDING',
        "admin_notes" text,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_reports_against_user" ON "user_reports" ("reported_id");
      CREATE INDEX "idx_reports_status" ON "user_reports" ("status");

      ALTER TABLE "user_reports" ADD CONSTRAINT "fk_reports_reporter" FOREIGN KEY ("reporter_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "user_reports" ADD CONSTRAINT "fk_reports_reported" FOREIGN KEY ("reported_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "user_reports" ADD CONSTRAINT "fk_reports_booking" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_reports" CASCADE;`);
  }
}
