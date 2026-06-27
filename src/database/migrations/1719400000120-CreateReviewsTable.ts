import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReviewsTable1719400000120 implements MigrationInterface {
  name = 'CreateReviewsTable1719400000120';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "reviews" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "booking_id" bigint UNIQUE NOT NULL,
        "client_id" bigint NOT NULL,
        "professional_id" bigint NOT NULL,
        "rating" int NOT NULL,
        "comment" text,
        "reply_text" text,
        "replyAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_reviews_professional_rating" ON "reviews" ("professional_id", "rating");
      
      ALTER TABLE "reviews" ADD CONSTRAINT "fk_reviews_booking" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "reviews" ADD CONSTRAINT "fk_reviews_client" FOREIGN KEY ("client_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "reviews" ADD CONSTRAINT "fk_reviews_professional" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reviews" CASCADE;`);
  }
}
