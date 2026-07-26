import { MigrationInterface, QueryRunner } from 'typeorm';

/** Registro desnormalizado de vistas de perfil y de servicios. */
export class AddViewRecords1719400000390 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DO $$ BEGIN
         CREATE TYPE "view_records_type_enum" AS ENUM ('PROFILE', 'SERVICE');
       EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "view_records" (
         "id" bigserial PRIMARY KEY,
         "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
         "type" "view_records_type_enum" NOT NULL,
         "professional_id" bigint NOT NULL,
         "service_id" bigint,
         "viewer_id" bigint NOT NULL,
         "viewer_firstname" varchar(255) NOT NULL,
         "viewer_lastname" varchar(255) NOT NULL,
         "viewer_picture_profile" text,
         "viewer_city_id" bigint,
         "viewer_city_name" varchar(255),
         "view_count" integer NOT NULL DEFAULT 1,
         "created_at" TIMESTAMP NOT NULL DEFAULT now(),
         "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
         CONSTRAINT "UQ_view_records_uuid" UNIQUE ("uuid")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_view_records_pro_type" ON "view_records" ("professional_id", "type")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_view_records_service" ON "view_records" ("service_id")`,
    );
    // Clave lógica de upsert (una fila por viewer + objetivo). service_id NULL en
    // vistas de perfil se normaliza a 0 para que el índice único aplique.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_view_records_viewer_target"
         ON "view_records" ("viewer_id", "type", "professional_id", (COALESCE("service_id", 0)))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "view_records"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "view_records_type_enum"`);
  }
}
