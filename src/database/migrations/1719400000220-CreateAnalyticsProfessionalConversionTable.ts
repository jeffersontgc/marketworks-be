import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsProfessionalConversionTable1719400000220 implements MigrationInterface {
  name = 'CreateAnalyticsProfessionalConversionTable1719400000220';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_professional_conversion" (
        "id" bigserial PRIMARY KEY,
        "professional_id" bigint NOT NULL,
        "chats_opened_count" int NOT NULL DEFAULT 0,
        "offers_sent_count" int NOT NULL DEFAULT 0,
        "offers_accepted_count" int NOT NULL DEFAULT 0,
        "offers_rejected_count" int NOT NULL DEFAULT 0,
        "chat_to_booking_rate" numeric(5,2) NOT NULL DEFAULT 0,
        "last_negotiation_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "analytics_professional_conversion" ADD CONSTRAINT "fk_analytics_pro_conv_user" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_professional_conversion" CASCADE;`);
  }
}
