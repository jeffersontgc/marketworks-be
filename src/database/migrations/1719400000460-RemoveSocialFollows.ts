import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Elimina por completo la funcionalidad de seguidores (retirada del producto):
 * tabla user_follows, contador en users, preferencia allow_follows y el valor
 * FOLLOW del enum notification_type (recreando el tipo, PG no soporta DROP
 * VALUE). También borra las notificaciones FOLLOW existentes y el registro de
 * la migración original (su archivo fue eliminado del repo).
 */
export class RemoveSocialFollows1719400000460 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_follows"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "followers_count"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_notification_settings" DROP COLUMN IF EXISTS "allow_follows"`,
    );

    // Quitar FOLLOW del enum: borrar filas que lo usan y recrear el tipo.
    await queryRunner.query(
      `DELETE FROM "notifications" WHERE "type" = 'FOLLOW'`,
    );
    const hasFollow: { count: string }[] = await queryRunner.query(
      `SELECT COUNT(*)::int AS count FROM pg_enum e
         JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'notification_type' AND e.enumlabel = 'FOLLOW'`,
    );
    if (Number(hasFollow[0]?.count ?? 0) > 0) {
      await queryRunner.query(
        `ALTER TYPE "notification_type" RENAME TO "notification_type_old"`,
      );
      await queryRunner.query(
        `CREATE TYPE "notification_type" AS ENUM ('MESSAGE', 'REVIEW', 'SERVICE_NEW', 'BOOKING', 'PROMO', 'SYSTEM')`,
      );
      await queryRunner.query(
        `ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "notification_type" USING "type"::text::"notification_type"`,
      );
      await queryRunner.query(`DROP TYPE "notification_type_old"`);
    }

    // El archivo de AddSocialFollows1719400000400 fue eliminado del repo:
    // limpiar su registro para que la tabla migrations quede consistente.
    await queryRunner.query(
      `DELETE FROM "migrations" WHERE "name" = 'AddSocialFollows1719400000400'`,
    );
  }

  public async down(): Promise<void> {
    // Retiro definitivo del producto: no hay vuelta atrás.
  }
}
