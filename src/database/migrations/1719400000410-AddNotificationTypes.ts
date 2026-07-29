import { MigrationInterface, QueryRunner } from 'typeorm';

/** Nuevo tipo de notificación: PROMO (promoción). */
export class AddNotificationTypes1719400000410 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PROMO'`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no soporta eliminar valores de un enum; no-op.
  }
}
