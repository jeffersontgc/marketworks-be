import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Social: seguimiento de profesionales, contador de seguidores, preferencias de
 * notificación (promos/follows), idempotencia de promo y token push (Expo).
 */
export class AddSocialFollows1719400000400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Tabla de seguimientos.
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "user_follows" (
         "id" bigserial PRIMARY KEY,
         "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
         "follower_id" bigint NOT NULL,
         "professional_id" bigint NOT NULL,
         "created_at" TIMESTAMP NOT NULL DEFAULT now(),
         CONSTRAINT "UQ_user_follows_uuid" UNIQUE ("uuid"),
         CONSTRAINT "UQ_user_follows_pair" UNIQUE ("follower_id", "professional_id")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_follows_professional" ON "user_follows" ("professional_id")`,
    );

    // Contador desnormalizado + token push en users.
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "followers_count" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "expo_push_token" varchar(255)`,
    );

    // Preferencias de notificación.
    await queryRunner.query(
      `ALTER TABLE "user_notification_settings" ADD COLUMN IF NOT EXISTS "allow_promos" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_notification_settings" ADD COLUMN IF NOT EXISTS "allow_follows" boolean NOT NULL DEFAULT true`,
    );

    // Idempotencia de notificación de promo.
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "promo_notified_at" timestamp`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "promo_notified_at"`);
    await queryRunner.query(`ALTER TABLE "user_notification_settings" DROP COLUMN IF EXISTS "allow_follows"`);
    await queryRunner.query(`ALTER TABLE "user_notification_settings" DROP COLUMN IF EXISTS "allow_promos"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "expo_push_token"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "followers_count"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_follows"`);
  }
}
