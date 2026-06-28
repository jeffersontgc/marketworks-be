import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserVerificationStatus1719400000240
  implements MigrationInterface
{
  name = 'AddUserVerificationStatus1719400000240';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "verification_status" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');
      ALTER TABLE "users"
        ADD COLUMN "verification_status" "verification_status" NOT NULL DEFAULT 'UNVERIFIED';
    `);

    // Mantener consistencia: los usuarios ya verificados quedan como VERIFIED.
    await queryRunner.query(`
      UPDATE "users" SET "verification_status" = 'VERIFIED' WHERE "is_verified" = true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "verification_status";
      DROP TYPE IF EXISTS "verification_status";
    `);
  }
}
