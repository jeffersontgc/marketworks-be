import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalyticsProfessionalReputationTable1719400000230 implements MigrationInterface {
  name = 'CreateAnalyticsProfessionalReputationTable1719400000230';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "analytics_professional_reputation" (
        "id" bigserial PRIMARY KEY,
        "professional_id" bigint NOT NULL,
        "avg_rating" numeric(3,2) NOT NULL DEFAULT 0,
        "total_reviews_count" int NOT NULL DEFAULT 0,
        "five_star_count" int NOT NULL DEFAULT 0,
        "most_profitable_service_id" bigint,
        "most_profitable_service_name" varchar(255),
        "updated_at" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      );
      ALTER TABLE "analytics_professional_reputation" ADD CONSTRAINT "fk_analytics_pro_rep_user" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "analytics_professional_reputation" ADD CONSTRAINT "fk_analytics_pro_rep_service" FOREIGN KEY ("most_profitable_service_id") REFERENCES "services" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "analytics_professional_reputation" CASCADE;`);
  }
}
