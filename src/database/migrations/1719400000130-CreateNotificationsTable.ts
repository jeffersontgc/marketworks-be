import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotificationsTable1719400000130 implements MigrationInterface {
  name = 'CreateNotificationsTable1719400000130';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "user_id" bigint NOT NULL,
        "type" "notification_type" NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text NOT NULL,
        "redirect_uuid" uuid,
        "is_read" boolean NOT NULL DEFAULT false,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_notifications_unread" ON "notifications" ("user_id", "is_read");
      ALTER TABLE "notifications" ADD CONSTRAINT "fk_notifications_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications" CASCADE;`);
  }
}
