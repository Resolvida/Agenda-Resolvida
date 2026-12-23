import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql as rawSql } from 'drizzle-orm';
import { env } from '../config/env.js';
import * as schema from './schema.js';

export const sql = postgres(env.DATABASE_URL, { max: 10, onnotice: () => {} });
export const db = drizzle(sql, { schema });

export type Database = typeof db;
/** Handle recebido dentro de db.transaction(); aceita tambem o proprio db. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
export type DbOrTx = Database | Tx;

/** Executa fn numa transacao (commit se resolver, rollback se lancar). */
export function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

/** Lock consultivo por transacao (64 bits) p/ serializar agendamentos de um tenant+dia. */
export async function advisoryXactLock(tx: DbOrTx, key: string): Promise<void> {
  await tx.execute(rawSql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

/** Detecta violacao da EXCLUDE anti double-booking (SQLSTATE 23P01). */
export function isExclusionViolation(err: unknown): boolean {
  let e: any = err;
  while (e) {
    if (e.code === '23P01') return true;
    e = e.cause;
  }
  return false;
}

/** Detecta unique violation (23505). */
export function isUniqueViolation(err: unknown): boolean {
  let e: any = err;
  while (e) {
    if (e.code === '23505') return true;
    e = e.cause;
  }
  return false;
}
