import { buildApp } from './app.js';
import { env } from './config/env.js';
import { sql } from './db/client.js';
import { startJobs } from './jobs/index.js';

const app = await buildApp();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'encerrando');
  await app.close();
  await sql.end({ timeout: 5 });
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  startJobs();
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
