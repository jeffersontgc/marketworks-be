import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserNotificationSettingsTable1719400000050 implements MigrationInterface {
  name = 'CreateUserNotificationSettingsTable1719400000050';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_notification_settings" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "user_id" bigint UNIQUE NOT NULL,
        "allow_messages" boolean NOT NULL DEFAULT true,
        "allow_reviews" boolean NOT NULL DEFAULT true,
        "allow_services" boolean NOT NULL DEFAULT true,
        "allow_promos" boolean NOT NULL DEFAULT true,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "user_notification_settings" ADD CONSTRAINT "fk_notification_settings_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_notification_settings" CASCADE;`);
  }
}
