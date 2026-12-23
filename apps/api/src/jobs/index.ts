import cron from 'node-cron';
import { runBillingJob } from './billing.job.js';

/** Agenda os jobs internos (node-cron). Retorna funcao para parar. Chamado por server.ts. */
export function startJobs(): () => void {
  const tasks = [
    // 08:00 e 20:00 UTC (como o cron antigo): expirar trials + lembretes de cobranca
    cron.schedule('0 8,20 * * *', () => {
      runBillingJob().then(
        (r) => r.ran && console.info('[jobs] billing', r),
        (e) => console.error('[jobs] billing falhou', e),
      );
    }, { timezone: 'UTC' }),
  ];
  return () => tasks.forEach((t) => void t.stop());
}

export { runBillingJob } from './billing.job.js';
