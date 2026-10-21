import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersTable1719400000020 implements MigrationInterface {
  name = 'CreateUsersTable1719400000020';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "firstname" varchar(100) NOT NULL,
        "lastname" varchar(100) NOT NULL,
        "description" text,
        "phone" varchar(50),
        "email" varchar(255) UNIQUE NOT NULL,
        "password" varchar(255),
        "auth_provider" varchar(20) NOT NULL DEFAULT 'local',
        "google_id" varchar(255) UNIQUE,
        "picture_profile" varchar(512),
        "expo_push_token" varchar(255),
        "city_id" bigint,
        "municipality_id" bigint,
        "role_id" bigint,
        "latitude" numeric(10,7),
        "longitude" numeric(10,7),
        "is_verified" boolean NOT NULL DEFAULT false,
        "handles_emergencies" boolean NOT NULL DEFAULT false,
        "is_bilingual" boolean NOT NULL DEFAULT false,
        "languages" text[],
        "work_type_id" bigint,
        "ban_type" "ban_status" NOT NULL DEFAULT 'ACTIVE',
        "ban_until" timestamp,
        "ban_reason" text,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_users_names" ON "users" ("firstname", "lastname");
      CREATE INDEX "idx_users_work_type" ON "users" ("work_type_id");
      CREATE INDEX "idx_users_city" ON "users" ("city_id");
      CREATE INDEX "idx_users_municipality" ON "users" ("municipality_id");
      CREATE INDEX "idx_users_role" ON "users" ("role_id");
      CREATE INDEX "idx_users_emergencies_verified" ON "users" ("handles_emergencies", "is_verified");
      CREATE INDEX "idx_users_ban_control" ON "users" ("ban_type", "ban_until");
      CREATE INDEX "idx_users_created_at" ON "users" ("createdAt");

      ALTER TABLE "users" ADD CONSTRAINT "fk_users_work_type" FOREIGN KEY ("work_type_id") REFERENCES "works" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "users" ADD CONSTRAINT "fk_users_city" FOREIGN KEY ("city_id") REFERENCES "cities" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "users" ADD CONSTRAINT "fk_users_municipality" FOREIGN KEY ("municipality_id") REFERENCES "municipalities" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "users" ADD CONSTRAINT "fk_users_role" FOREIGN KEY ("role_id") REFERENCES "roles" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "users" CASCADE;`);
  }
}
