import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceSchedulesTable1719400000260 implements MigrationInterface {
  name = 'CreateServiceSchedulesTable1719400000260';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "service_schedules_day_of_week_enum" AS ENUM (
          'MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;

      CREATE TABLE "service_schedules" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
        "service_id" bigint NOT NULL,
        "day_of_week" "service_schedules_day_of_week_enum" NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "start_time" varchar(5),
        "end_time" varchar(5),
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "uq_service_schedules_uuid" UNIQUE ("uuid"),
        CONSTRAINT "uq_service_schedule_day" UNIQUE ("service_id", "day_of_week")
      );
      ALTER TABLE "service_schedules" ADD CONSTRAINT "fk_service_schedules_service" FOREIGN KEY ("service_id") REFERENCES "services" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "service_schedules" CASCADE;`);
    await queryRunner.query(`DROP TYPE IF EXISTS "service_schedules_day_of_week_enum";`);
  }
}
