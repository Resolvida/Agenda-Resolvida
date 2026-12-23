import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../config/env.js';

const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function runMigrations(url = env.DATABASE_URL): Promise<void> {
  const conn = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(conn), { migrationsFolder: folder });
  } finally {
    await conn.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then(() => console.log('migrations aplicadas'))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
