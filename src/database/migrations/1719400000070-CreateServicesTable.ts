import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServicesTable1719400000070 implements MigrationInterface {
  name = 'CreateServicesTable1719400000070';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "services" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "professional_id" bigint NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text NOT NULL,
        "icon_url" varchar(512),
        "price_type" varchar(50) NOT NULL,
        "base_price" numeric(10,2),
        "currency" varchar(3) NOT NULL DEFAULT 'NIO',
        "is_active" boolean NOT NULL DEFAULT true,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_services_professional_active" ON "services" ("professional_id", "is_active");
      ALTER TABLE "services" ADD CONSTRAINT "fk_services_professional" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "services" CASCADE;`);
  }
}
