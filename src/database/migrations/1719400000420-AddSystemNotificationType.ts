import { MigrationInterface, QueryRunner } from 'typeorm';

/** Tipo de notificación SYSTEM (suscripción, hitos, recordatorios generales). */
export class AddSystemNotificationType1719400000420 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'SYSTEM'`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no soporta eliminar valores de un enum; no-op.
  }
}
