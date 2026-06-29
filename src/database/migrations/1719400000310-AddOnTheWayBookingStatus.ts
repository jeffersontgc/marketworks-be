import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOnTheWayBookingStatus1719400000310 implements MigrationInterface {
  name = 'AddOnTheWayBookingStatus1719400000310';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Agrega 'ON_THE_WAY' al enum, posicionado entre ACCEPTED e IN_PROGRESS.
    await queryRunner.query(
      `ALTER TYPE "booking_status" ADD VALUE IF NOT EXISTS 'ON_THE_WAY' BEFORE 'IN_PROGRESS';`,
    );
  }

  public async down(): Promise<void> {
    // Postgres no permite eliminar valores de un enum de forma sencilla.
    // No-op: revertir requeriría recrear el tipo.
  }
}
