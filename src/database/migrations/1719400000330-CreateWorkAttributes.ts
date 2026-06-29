import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWorkAttributes1719400000330 implements MigrationInterface {
  name = 'CreateWorkAttributes1719400000330';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "work_attributes_type_enum" AS ENUM (
          'SINGLE_SELECT','MULTI_SELECT','BOOLEAN','NUMBER','TEXT'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;

      -- Oficio al que pertenece cada servicio (define sus atributos).
      ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "work_id" bigint;
      DO $$ BEGIN
        ALTER TABLE "services" ADD CONSTRAINT "fk_services_work"
          FOREIGN KEY ("work_id") REFERENCES "works" ("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN null; END $$;
      CREATE INDEX IF NOT EXISTS "idx_services_work" ON "services" ("work_id");

      -- Definición de atributos por oficio.
      CREATE TABLE IF NOT EXISTS "work_attributes" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
        "work_id" bigint NOT NULL,
        "key" varchar(80) NOT NULL,
        "label" varchar(200) NOT NULL,
        "type" "work_attributes_type_enum" NOT NULL,
        "help_text" varchar(255),
        "unit" varchar(30),
        "is_filterable" boolean NOT NULL DEFAULT true,
        "sort_order" int NOT NULL DEFAULT 0,
        "depends_on_key" varchar(80),
        "depends_on_value" varchar(80),
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "uq_work_attributes_uuid" UNIQUE ("uuid"),
        CONSTRAINT "uq_work_attribute_key" UNIQUE ("work_id", "key")
      );
      ALTER TABLE "work_attributes" ADD CONSTRAINT "fk_work_attributes_work"
        FOREIGN KEY ("work_id") REFERENCES "works" ("id") ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS "idx_work_attribute_work" ON "work_attributes" ("work_id");

      -- Opciones de atributos SELECT.
      CREATE TABLE IF NOT EXISTS "work_attribute_options" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
        "attribute_id" bigint NOT NULL,
        "value" varchar(80) NOT NULL,
        "label" varchar(120) NOT NULL,
        "sort_order" int NOT NULL DEFAULT 0,
        CONSTRAINT "uq_work_attribute_options_uuid" UNIQUE ("uuid")
      );
      ALTER TABLE "work_attribute_options" ADD CONSTRAINT "fk_work_attr_option_attr"
        FOREIGN KEY ("attribute_id") REFERENCES "work_attributes" ("id") ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS "idx_work_attr_option_attr" ON "work_attribute_options" ("attribute_id");

      -- Valores asignados por cada servicio.
      CREATE TABLE IF NOT EXISTS "service_attribute_values" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
        "service_id" bigint NOT NULL,
        "attribute_id" bigint NOT NULL,
        "attribute_key" varchar(80) NOT NULL,
        "option_values" text[],
        "value_text" text,
        "value_number" numeric(12,2),
        "value_bool" boolean,
        CONSTRAINT "uq_service_attribute_values_uuid" UNIQUE ("uuid"),
        CONSTRAINT "uq_service_attribute" UNIQUE ("service_id", "attribute_id")
      );
      ALTER TABLE "service_attribute_values" ADD CONSTRAINT "fk_service_attr_value_service"
        FOREIGN KEY ("service_id") REFERENCES "services" ("id") ON DELETE CASCADE;
      ALTER TABLE "service_attribute_values" ADD CONSTRAINT "fk_service_attr_value_attr"
        FOREIGN KEY ("attribute_id") REFERENCES "work_attributes" ("id") ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS "idx_service_attr_value_service" ON "service_attribute_values" ("service_id");
      CREATE INDEX IF NOT EXISTS "idx_service_attr_value_attr" ON "service_attribute_values" ("attribute_id");
      -- Índice GIN para filtrado facetado por opciones.
      CREATE INDEX IF NOT EXISTS "idx_service_attr_value_options" ON "service_attribute_values" USING GIN ("option_values");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "service_attribute_values" CASCADE;
      DROP TABLE IF EXISTS "work_attribute_options" CASCADE;
      DROP TABLE IF EXISTS "work_attributes" CASCADE;
      ALTER TABLE "services" DROP CONSTRAINT IF EXISTS "fk_services_work";
      DROP INDEX IF EXISTS "idx_services_work";
      ALTER TABLE "services" DROP COLUMN IF EXISTS "work_id";
      DROP TYPE IF EXISTS "work_attributes_type_enum";
    `);
  }
}
