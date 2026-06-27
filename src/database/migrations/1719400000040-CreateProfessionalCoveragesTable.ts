import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProfessionalCoveragesTable1719400000040 implements MigrationInterface {
  name = 'CreateProfessionalCoveragesTable1719400000040';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "professional_coverages" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "professional_id" bigint NOT NULL,
        "all_coverage" boolean NOT NULL DEFAULT false,
        "label" varchar(150),
        "latitude" numeric(10,7),
        "longitude" numeric(10,7),
        "radius_km" numeric(5,2),
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_coverages_professional" ON "professional_coverages" ("professional_id");
      CREATE INDEX "idx_coverages_global" ON "professional_coverages" ("all_coverage");
      ALTER TABLE "professional_coverages" ADD CONSTRAINT "fk_coverages_professional" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "professional_coverages" CASCADE;`);
  }
}
