import source from '../../../ormconfig';
import { User } from '../../users/entities/user.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';
import { SubscriptionStatus } from '../../utils/enums';

/**
 * Seed de PRUEBA para alternar el plan de un profesional sin pasar por Stripe.
 * Sirve para verificar el gating Free vs Pro de la app.
 *
 *   # Otorgar plan Pro (suscripción ACTIVE, vence en 30 días)
 *   yarn db:seed:subscription
 *
 *   # Revocar (volver a Free): elimina la suscripción de prueba
 *   REVOKE=1 yarn db:seed:subscription
 *
 *   # Para otro usuario:
 *   PRO_EMAIL=otro@correo.com yarn db:seed:subscription
 */
const PRO_EMAIL = process.env.PRO_EMAIL || 'jeffersonirigoyen@gmail.com';
const REVOKE = process.env.REVOKE === '1';
const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await source.initialize();
  try {
    const userRepo = source.getRepository(User);
    const subRepo = source.getRepository(Subscription);

    const user = await userRepo.findOne({ where: { email: PRO_EMAIL } });
    if (!user) throw new Error(`No existe usuario con email ${PRO_EMAIL}.`);

    const existing = await subRepo.findOne({ where: { userId: user.id } });

    if (REVOKE) {
      if (existing) {
        await subRepo.delete({ userId: user.id });
        console.log(`✅ Suscripción eliminada. ${PRO_EMAIL} vuelve a plan Free.`);
      } else {
        console.log(`ℹ️  ${PRO_EMAIL} ya estaba en plan Free (sin suscripción).`);
      }
      return;
    }

    const now = new Date();
    const payload = {
      userId: user.id,
      stripeCustomerId: `cus_test_${user.id}`,
      stripeSubscriptionId: `sub_test_${user.id}`,
      stripePriceId: 'price_test_pro',
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: new Date(now.getTime() + 30 * DAY),
      cancelAtPeriodEnd: false,
    };

    if (existing) {
      await subRepo.save({ ...existing, ...payload });
    } else {
      await subRepo.save(subRepo.create(payload));
    }

    console.log(
      `✅ Plan Pro (ACTIVE) otorgado a ${PRO_EMAIL}. Vence en 30 días.`,
    );
  } catch (error: any) {
    console.error('Error en seed de suscripción:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
