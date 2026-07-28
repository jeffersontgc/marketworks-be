import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sistema de soporte al cliente:
 * - Rol SUPPORT en la tabla roles.
 * - Conversaciones sin servicio: booking_id nullable + tipo SERVICE/SUPPORT.
 * - Tickets de soporte (con prioridad Pro y métricas de respuesta).
 * - FAQs editables desde console.
 */
export class AddSupportSystem1719400000450 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Rol SUPPORT (el valor del enum se agregó en la migración anterior).
    await queryRunner.query(
      `INSERT INTO "roles" ("value", "name", "status")
       SELECT 'SUPPORT', 'Soporte', true
        WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "value" = 'SUPPORT')`,
    );

    // Conversaciones: soporte no tiene booking.
    await queryRunner.query(
      `ALTER TABLE "conversations" ALTER COLUMN "booking_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "conversation_type" AS ENUM ('SERVICE', 'SUPPORT');
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations"
         ADD COLUMN IF NOT EXISTS "type" "conversation_type" NOT NULL DEFAULT 'SERVICE'`,
    );

    // Tickets de soporte.
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "support_ticket_status" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "support_ticket_category" AS ENUM ('PAYMENTS', 'ACCOUNT', 'BOOKINGS', 'VERIFICATION', 'OTHER');
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "support_tickets" (
         "id" bigserial PRIMARY KEY,
         "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
         "user_id" bigint NOT NULL,
         "title" varchar(255) NOT NULL,
         "reason" text NOT NULL,
         "category" "support_ticket_category" NOT NULL DEFAULT 'OTHER',
         "status" "support_ticket_status" NOT NULL DEFAULT 'OPEN',
         "is_pro" boolean NOT NULL DEFAULT false,
         "assigned_to_id" bigint,
         "conversation_id" bigint,
         "first_response_at" TIMESTAMP,
         "resolved_at" TIMESTAMP,
         "rating" integer,
         "created_at" TIMESTAMP NOT NULL DEFAULT now(),
         "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
         CONSTRAINT "UQ_support_tickets_uuid" UNIQUE ("uuid")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_tickets_status" ON "support_tickets" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_tickets_user" ON "support_tickets" ("user_id")`,
    );

    // FAQs editables.
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "faq_audience" AS ENUM ('ALL', 'CLIENT', 'PROFESSIONAL');
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "support_faqs" (
         "id" bigserial PRIMARY KEY,
         "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
         "question" varchar(500) NOT NULL,
         "answer" text NOT NULL,
         "audience" "faq_audience" NOT NULL DEFAULT 'ALL',
         "sort_order" integer NOT NULL DEFAULT 0,
         "is_active" boolean NOT NULL DEFAULT true,
         "created_at" TIMESTAMP NOT NULL DEFAULT now(),
         "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
         CONSTRAINT "UQ_support_faqs_uuid" UNIQUE ("uuid")
       )`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_faqs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "support_tickets"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "faq_audience"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "support_ticket_category"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "support_ticket_status"`);
    await queryRunner.query(
      `ALTER TABLE "conversations" DROP COLUMN IF EXISTS "type"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "conversation_type"`);
    await queryRunner.query(`DELETE FROM "roles" WHERE "value" = 'SUPPORT'`);
  }
}
