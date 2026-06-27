import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSubscriptionsTable1719400000150 implements MigrationInterface {
  name = 'CreateSubscriptionsTable1719400000150';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "subscriptions" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "user_id" bigint UNIQUE NOT NULL,
        "stripe_customer_id" varchar(255) UNIQUE NOT NULL,
        "stripe_subscription_id" varchar(255) UNIQUE,
        "stripe_price_id" varchar(255) NOT NULL,
        "status" "subscription_status" NOT NULL DEFAULT 'incomplete',
        "current_period_start" timestamp,
        "current_period_end" timestamp,
        "cancel_at_period_end" boolean NOT NULL DEFAULT false,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "subscriptions" ADD CONSTRAINT "fk_subscriptions_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "subscriptions" CASCADE;`);
  }
}
