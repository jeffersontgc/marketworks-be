import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEnums1719400000000 implements MigrationInterface {
  name = 'CreateEnums1719400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "ban_status" AS ENUM ('ACTIVE', 'TEMPORARY', 'PERMANENT');
      CREATE TYPE "booking_status" AS ENUM ('PENDING', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'CANCELLED', 'COMPLETED');
      CREATE TYPE "message_type" AS ENUM ('TEXT', 'OFFER');
      CREATE TYPE "offer_status" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'COUNTERED');
      CREATE TYPE "notification_type" AS ENUM ('MESSAGE', 'REVIEW', 'SERVICE_NEW', 'BOOKING');
      CREATE TYPE "report_reason" AS ENUM ('SCAM', 'NO_SHOW', 'BAD_BEHAVIOR', 'POOR_WORK', 'OTHER');
      CREATE TYPE "report_status" AS ENUM ('PENDING', 'INVESTIGATING', 'RESOLVED', 'DISMISSED');
      CREATE TYPE "subscription_status" AS ENUM ('incomplete', 'incomplete_expired', 'active', 'past_due', 'canceled', 'unpaid', 'trialing');
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TYPE IF EXISTS "subscription_status";
      DROP TYPE IF EXISTS "report_status";
      DROP TYPE IF EXISTS "report_reason";
      DROP TYPE IF EXISTS "notification_type";
      DROP TYPE IF EXISTS "offer_status";
      DROP TYPE IF EXISTS "message_type";
      DROP TYPE IF EXISTS "booking_status";
      DROP TYPE IF EXISTS "ban_status";
    `);
  }
}
