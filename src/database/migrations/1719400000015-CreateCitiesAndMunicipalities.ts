import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCitiesAndMunicipalities1719400000015 implements MigrationInterface {
  name = 'CreateCitiesAndMunicipalities1719400000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Crear tabla 'cities'
    await queryRunner.query(`
      CREATE TABLE "cities" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "name" varchar(100) UNIQUE NOT NULL
      );
      CREATE INDEX "idx_cities_name" ON "cities" ("name");
    `);

    // 2. Crear tabla 'municipalities'
    await queryRunner.query(`
      CREATE TABLE "municipalities" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "name" varchar(100) NOT NULL,
        "city_id" bigint NOT NULL,
        CONSTRAINT "fk_municipalities_city" FOREIGN KEY ("city_id") REFERENCES "cities" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE
      );
      CREATE INDEX "idx_municipalities_name" ON "municipalities" ("name");
      CREATE INDEX "idx_municipalities_city" ON "municipalities" ("city_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "municipalities" CASCADE;
      DROP TABLE IF EXISTS "cities" CASCADE;
    `);
  }
}
