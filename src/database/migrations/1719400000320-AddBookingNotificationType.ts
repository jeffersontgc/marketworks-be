import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBookingNotificationType1719400000320 implements MigrationInterface {
  name = 'AddBookingNotificationType1719400000320';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'BOOKING';`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no permite eliminar valores de un enum de forma sencilla. No-op.
  }
}
