import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Valor SUPPORT en el enum de roles. Va en su propia migración: Postgres no
 * permite USAR un valor de enum recién agregado dentro de la misma transacción.
 */
export class AddSupportRoleEnum1719400000440 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'SUPPORT'`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no soporta eliminar valores de un enum; no-op.
  }
}
