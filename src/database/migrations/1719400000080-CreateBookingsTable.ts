import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBookingsTable1719400000080 implements MigrationInterface {
  name = 'CreateBookingsTable1719400000080';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "bookings" (
        "id" bigserial PRIMARY KEY,
        "uuid" uuid UNIQUE NOT NULL DEFAULT (gen_random_uuid()),
        "client_id" bigint NOT NULL,
        "professional_id" bigint NOT NULL,
        "service_id" bigint,
        "title" varchar(255) NOT NULL,
        "status" "booking_status" NOT NULL DEFAULT 'PENDING',
        "description" text NOT NULL,
        "scheduled_at" timestamp NOT NULL,
        "address" text,
        "latitude" numeric(10,7),
        "longitude" numeric(10,7),
        "total_price" numeric(10,2),
        "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "deletedAt" timestamp
      );
      ALTER TABLE "bookings" ADD CONSTRAINT "fk_bookings_client" FOREIGN KEY ("client_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "bookings" ADD CONSTRAINT "fk_bookings_professional" FOREIGN KEY ("professional_id") REFERENCES "users" ("id") ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;
      ALTER TABLE "bookings" ADD CONSTRAINT "fk_bookings_service" FOREIGN KEY ("service_id") REFERENCES "services" ("id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "bookings" CASCADE;`);
  }
}
