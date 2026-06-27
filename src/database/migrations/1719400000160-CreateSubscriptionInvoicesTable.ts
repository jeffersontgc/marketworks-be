import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSubscriptionInvoicesTable1719400000160 implements MigrationInterface {
  name = 'CreateSubscriptionInvoicesTable1719400000160';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "subscription_invoices" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "subscription_id" bigint NOT NULL,
        "stripe_invoice_id" varchar(255) UNIQUE NOT NULL,
        "amount" numeric(10,2) NOT NULL,
        "currency" varchar(3) NOT NULL DEFAULT 'USD',
        "invoice_pdf" varchar(512),
        "paid_at" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "subscription_invoices" ADD CONSTRAINT "fk_invoices_subscription" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_invoices" CASCADE;`);
  }
}
