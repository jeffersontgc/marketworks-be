import { MigrationInterface, QueryRunner } from 'typeorm';

/** Nuevos tipos de notificación: FOLLOW (nuevo seguidor) y PROMO (promoción). */
export class AddNotificationTypes1719400000410 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'FOLLOW'`,
    );
    await queryRunner.query(
      `ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PROMO'`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no soporta eliminar valores de un enum; no-op.
  }
}
