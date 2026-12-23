import { afterAll, describe, expect, it } from 'vitest';
import { db, isExclusionViolation, sql } from '../client.js';
import * as s from '../schema.js';

// Requer Postgres no ar com migrations aplicadas (npm run db:up && npm run db:migrate).
// Tudo roda dentro de uma transacao que e desfeita no fim (nao suja o banco).
class Rollback extends Error {}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const at = (hhmm: string) => new Date(`2030-01-07T${hhmm}:00-03:00`);

async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await db
    .transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
}

async function setup(tx: Tx) {
  const [t] = await tx.insert(s.tenants).values({ slug: `t-${Date.now()}`, name: 'T Teste', phone: '11999990000' }).returning();
  const tenantId = t!.id;
  const [sv] = await tx.insert(s.services).values({ tenantId, name: 'S', durationMinutes: 60 }).returning();
  const [p1, p2] = await tx.insert(s.professionals).values([{ tenantId, name: 'P1' }, { tenantId, name: 'P2' }]).returning();
  const [c] = await tx.insert(s.clients).values({ tenantId, name: 'Cliente', phone: '11988887777' }).returning();
  const mk = (professionalId: string, from: string, to: string, extra: Partial<typeof s.appointments.$inferInsert> = {}) => ({
    tenantId, serviceId: sv!.id, professionalId, clientId: c!.id, serviceName: 'S', professionalName: 'P',
    clientName: 'Cliente', clientPhone: '11988887777', durationMinutes: 60, startsAt: at(from), endsAt: at(to), ...extra,
  });
  return { mk, p1: p1!.id, p2: p2!.id };
}

/** Insere dentro de um savepoint; devolve true se a EXCLUDE (23P01) rejeitou. */
async function rejected(tx: Tx, row: typeof s.appointments.$inferInsert) {
  try {
    await tx.transaction((sp) => sp.insert(s.appointments).values(row));
    return false;
  } catch (e) {
    if (isExclusionViolation(e)) return true;
    throw e;
  }
}

describe('appointments_no_overlap', () => {
  afterAll(() => sql.end());

  it('rejeita sobreposicao do mesmo profissional', () =>
    inRollback(async (tx) => {
      const { mk, p1 } = await setup(tx);
      await tx.insert(s.appointments).values(mk(p1, '10:00', '11:00'));
      expect(await rejected(tx, mk(p1, '10:30', '11:30'))).toBe(true);
      expect(await rejected(tx, mk(p1, '09:30', '10:30'))).toBe(true);
    }));

  it('aceita adjacente, outro profissional, cancelado e turma', () =>
    inRollback(async (tx) => {
      const { mk, p1, p2 } = await setup(tx);
      await tx.insert(s.appointments).values(mk(p1, '10:00', '11:00'));
      expect(await rejected(tx, mk(p1, '11:00', '12:00'))).toBe(false);
      expect(await rejected(tx, mk(p2, '10:00', '11:00'))).toBe(false);
      expect(await rejected(tx, mk(p1, '10:00', '11:00', { status: 'cancelled' }))).toBe(false);
      expect(await rejected(tx, mk(p1, '10:00', '11:00', { exclusive: false }))).toBe(false);
    }));
});
