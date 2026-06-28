import source from '../../../ormconfig';
import { User } from '../../users/entities/user.entity';
import { AnalyticsProfessionalFinancial } from '../../analytics/entities/analytics-professional-financial.entity';
import { AnalyticsProfessionalConversion } from '../../analytics/entities/analytics-professional-conversion.entity';
import { AnalyticsProfessionalReputation } from '../../analytics/entities/analytics-professional-reputation.entity';
import { AnalyticsProfessionalMonthly } from '../../analytics/entities/analytics-professional-monthly.entity';

/**
 * Seed de PRUEBA para la vista de Estadísticas del profesional.
 * Crea/actualiza las 3 filas de analítica (financiera, conversión y reputación)
 * para el profesional indicado, con datos realistas para visualizar las gráficas.
 * Idempotente: actualiza si ya existen, inserta si no.
 *
 *   PRO_EMAIL=otro@correo.com yarn ts-node src/database/seeds/analytics-test.seed.ts
 */
const PRO_EMAIL = process.env.PRO_EMAIL || 'jeffersonirigoyen@gmail.com';

async function upsert<T extends { professionalId: number }>(
  repo: import('typeorm').Repository<T>,
  professionalId: number,
  data: Partial<T>,
) {
  const existing = await repo.findOne({
    where: { professionalId } as any,
  });
  if (existing) {
    await repo.save({ ...existing, ...data } as any);
  } else {
    await repo.save(repo.create({ professionalId, ...data } as any));
  }
}

async function run() {
  await source.initialize();
  try {
    const userRepo = source.getRepository(User);
    const finRepo = source.getRepository(AnalyticsProfessionalFinancial);
    const convRepo = source.getRepository(AnalyticsProfessionalConversion);
    const repRepo = source.getRepository(AnalyticsProfessionalReputation);
    const monthlyRepo = source.getRepository(AnalyticsProfessionalMonthly);

    const user = await userRepo.findOne({ where: { email: PRO_EMAIL } });
    if (!user) throw new Error(`No existe usuario con email ${PRO_EMAIL}.`);

    const now = new Date();

    await upsert(finRepo, user.id, {
      totalEarnedNio: 184500,
      totalEarnedUsd: 5050,
      monthlyCompletedJobsCount: 2,
      jobsCompletedCount: 47,
      jobsCancelledCount: 6,
      lastWorkCompletedAt: now,
    });

    await upsert(convRepo, user.id, {
      chatsOpenedCount: 92,
      offersSentCount: 68,
      offersAcceptedCount: 41,
      offersRejectedCount: 27,
      chatToBookingRate: 44.57, // (41 / 92) * 100
      lastNegotiationAt: now,
    });

    await upsert(repRepo, user.id, {
      avgRating: 4.8,
      totalReviewsCount: 39,
      fiveStarCount: 31,
      mostProfitableServiceName: 'Instalación eléctrica residencial',
    });

    // Tendencia mensual: últimos 6 meses (relativo a la fecha actual).
    const trend = [
      { earnedNio: 18200, jobsCompletedCount: 5 },
      { earnedNio: 24600, jobsCompletedCount: 7 },
      { earnedNio: 21300, jobsCompletedCount: 6 },
      { earnedNio: 31800, jobsCompletedCount: 9 },
      { earnedNio: 28400, jobsCompletedCount: 8 },
      { earnedNio: 34900, jobsCompletedCount: 10 },
    ];
    for (let i = 0; i < trend.length; i++) {
      // i=0 es el mes más antiguo; el último corresponde al mes actual.
      const d = new Date(now.getFullYear(), now.getMonth() - (trend.length - 1 - i), 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const existing = await monthlyRepo.findOne({
        where: { professionalId: user.id, year, month },
      });
      const payload = {
        professionalId: user.id,
        year,
        month,
        earnedNio: trend[i].earnedNio,
        jobsCompletedCount: trend[i].jobsCompletedCount,
      };
      if (existing) {
        await monthlyRepo.save({ ...existing, ...payload });
      } else {
        await monthlyRepo.save(monthlyRepo.create(payload));
      }
    }

    console.log(`✅ Analítica de prueba creada/actualizada para ${PRO_EMAIL}`);
  } catch (error: any) {
    console.error('Error en seed de analítica:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
