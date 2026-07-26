import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Montos del mes materializados para el dashboard del profesional (exactos a
 * escala, sin depender de la lista acotada de reservas del cliente):
 * - earned_this_month_nio: cobrado este mes (COMPLETED del mes).
 * - pending_earnings_nio: por cobrar (ACCEPTED / ON_THE_WAY / IN_PROGRESS).
 */
export class AddFinancialMonthMoney1719400000370 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "analytics_professional_financials"
        ADD COLUMN IF NOT EXISTS "earned_this_month_nio" numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "analytics_professional_financials"
        ADD COLUMN IF NOT EXISTS "pending_earnings_nio" numeric(12,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "analytics_professional_financials" DROP COLUMN IF EXISTS "pending_earnings_nio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "analytics_professional_financials" DROP COLUMN IF EXISTS "earned_this_month_nio"`,
    );
  }
}
