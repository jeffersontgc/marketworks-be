import { MigrationInterface, QueryRunner } from 'typeorm';

/** Favoritos del cliente: servicios y profesionales guardados. */
export class AddUserFavorites1719400000430 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "user_favorites" (
         "id" bigserial PRIMARY KEY,
         "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
         "user_id" bigint NOT NULL,
         "service_id" bigint,
         "professional_id" bigint,
         "created_at" TIMESTAMP NOT NULL DEFAULT now(),
         CONSTRAINT "UQ_user_favorites_uuid" UNIQUE ("uuid"),
         CONSTRAINT "CHK_user_favorites_target"
           CHECK (("service_id" IS NOT NULL) <> ("professional_id" IS NOT NULL))
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_favorites_user" ON "user_favorites" ("user_id")`,
    );
    // Un favorito por usuario+servicio y por usuario+profesional.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_favorites_service"
         ON "user_favorites" ("user_id", "service_id") WHERE "service_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_favorites_professional"
         ON "user_favorites" ("user_id", "professional_id") WHERE "professional_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_favorites"`);
  }
}
