import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserAddressesTable1719400000290 implements MigrationInterface {
  name = 'CreateUserAddressesTable1719400000290';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_addresses" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "user_id" bigint NOT NULL,
        "label" varchar(100),
        "reference" text,
        "latitude" numeric(10,7) NOT NULL,
        "longitude" numeric(10,7) NOT NULL,
        "is_default" boolean NOT NULL DEFAULT false,
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      CREATE INDEX "idx_user_addresses_user" ON "user_addresses" ("user_id");
      ALTER TABLE "user_addresses" ADD CONSTRAINT "fk_user_addresses_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_addresses" CASCADE;`);
  }
}
