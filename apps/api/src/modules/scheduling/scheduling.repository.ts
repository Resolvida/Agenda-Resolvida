import { and, asc, count, desc, eq, gt, gte, lt, ne, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client.js';
import {
  appointments, clients, professionals, services, tenantClosures, tenantSettings, tenants, tenantSubscriptions,
} from '../../db/schema.js';
import type { Busy } from './engine.js';

export type ApptRow = typeof appointments.$inferSelect;
export type ApptInsert = typeof appointments.$inferInsert;

export const schedulingRepository = {
  async getTenantConfig(x: DbOrTx, tenantId: string) {
    const [r] = await x
      .select({ tenant: tenants, settings: tenantSettings, subscription: tenantSubscriptions })
      .from(tenants)
      .innerJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
      .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return r && !r.tenant.deletedAt ? r : null;
  },

  async getService(x: DbOrTx, tenantId: string, id: string) {
    const [s] = await x.select().from(services).where(and(eq(services.tenantId, tenantId), eq(services.id, id))).limit(1);
    return s ?? null;
  },

  /** Profissionais ativos (inativos/arquivados nunca contam), ordenados por nome. */
  activeProfessionals(x: DbOrTx, tenantId: string) {
    return x
      .select()
      .from(professionals)
      .where(and(eq(professionals.tenantId, tenantId), eq(professionals.active, true), sql`${professionals.archivedAt} is null`))
      .orderBy(asc(professionals.name), asc(professionals.id));
  },

  async getProfessional(x: DbOrTx, tenantId: string, id: string) {
    const [p] = await x.select().from(professionals).where(and(eq(professionals.tenantId, tenantId), eq(professionals.id, id))).limit(1);
    return p ?? null;
  },

  async isClosed(x: DbOrTx, tenantId: string, date: string) {
    const [c] = await x.select({ id: tenantClosures.id }).from(tenantClosures).where(and(eq(tenantClosures.tenantId, tenantId), eq(tenantClosures.date, date))).limit(1);
    return !!c;
  },

  async closuresBetween(x: DbOrTx, tenantId: string, from: string, to: string) {
    const rows = await x.select({ date: tenantClosures.date }).from(tenantClosures)
      .where(and(eq(tenantClosures.tenantId, tenantId), gte(tenantClosures.date, from), sql`${tenantClosures.date} <= ${to}`));
    return new Set(rows.map((r) => r.date));
  },

  /** Agendamentos ativos com horario (nao all_day) que tocam [from, to). */
  async busy(x: DbOrTx, tenantId: string, from: Date, to: Date): Promise<Busy[]> {
    const rows = await x
      .select({
        id: appointments.id, serviceId: appointments.serviceId, professionalId: appointments.professionalId,
        startsAt: appointments.startsAt, endsAt: appointments.endsAt, exclusive: appointments.exclusive,
      })
      .from(appointments)
      .where(and(
        eq(appointments.tenantId, tenantId), eq(appointments.status, 'active'), eq(appointments.allDay, false),
        lt(appointments.startsAt, to), gt(appointments.endsAt, from),
      ));
    return rows.map((r) => ({
      id: r.id, serviceId: r.serviceId, professionalId: r.professionalId, exclusive: r.exclusive,
      startMs: r.startsAt.getTime(), endMs: r.endsAt.getTime(),
    }));
  },

  async dayCount(x: DbOrTx, tenantId: string, serviceId: string, from: Date, to: Date, excludeId?: string) {
    const [r] = await x
      .select({ n: count() })
      .from(appointments)
      .where(and(
        eq(appointments.tenantId, tenantId), eq(appointments.serviceId, serviceId), eq(appointments.status, 'active'),
        eq(appointments.allDay, true), gte(appointments.startsAt, from), lt(appointments.startsAt, to),
        excludeId ? ne(appointments.id, excludeId) : undefined,
      ));
    return r?.n ?? 0;
  },

  /** Upsert por (tenant, telefone) SEM sobrescrever o nome de cliente existente. */
  async upsertClient(x: DbOrTx, tenantId: string, name: string, phone: string) {
    await x.insert(clients).values({ tenantId, name, phone }).onConflictDoUpdate({
      target: [clients.tenantId, clients.phone],
      set: { updatedAt: sql`now()` },
    });
    const [c] = await x.select().from(clients).where(and(eq(clients.tenantId, tenantId), eq(clients.phone, phone))).limit(1);
    return c!;
  },

  async insert(x: DbOrTx, v: ApptInsert) {
    const [r] = await x.insert(appointments).values(v).returning();
    return r!;
  },

  async update(x: DbOrTx, tenantId: string, id: string, v: Partial<ApptInsert>) {
    const [r] = await x.update(appointments).set(v).where(and(eq(appointments.tenantId, tenantId), eq(appointments.id, id))).returning();
    return r ?? null;
  },

  async find(x: DbOrTx, tenantId: string, id: string, forUpdate = false) {
    const q = x.select().from(appointments).where(and(eq(appointments.tenantId, tenantId), eq(appointments.id, id))).limit(1);
    const [r] = await (forUpdate ? q.for('update') : q);
    return r ?? null;
  },

  async findByManageHash(x: DbOrTx, hash: Buffer, forUpdate = false) {
    const q = x.select().from(appointments).where(eq(appointments.manageTokenHash, hash)).limit(1);
    const [r] = await (forUpdate ? q.for('update') : q);
    return r ?? null;
  },

  /** Agendamentos ativos futuros do telefone no tenant (anti-abuso). */
  async countActiveFuture(x: DbOrTx, tenantId: string, phone: string, now: Date) {
    const [r] = await x.select({ n: count() }).from(appointments).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.clientPhone, phone), eq(appointments.status, 'active'), gt(appointments.endsAt, now),
    ));
    return r?.n ?? 0;
  },

  async list(tenantId: string, f: { from: Date; to: Date; status?: ApptRow['status']; professionalId?: string; limit: number; offset: number }) {
    const where = and(
      eq(appointments.tenantId, tenantId), gte(appointments.startsAt, f.from), lt(appointments.startsAt, f.to),
      f.status ? eq(appointments.status, f.status) : undefined,
      f.professionalId ? eq(appointments.professionalId, f.professionalId) : undefined,
    );
    const [rows, [tot]] = await Promise.all([
      db.select().from(appointments).where(where).orderBy(asc(appointments.startsAt), desc(appointments.createdAt)).limit(f.limit).offset(f.offset),
      db.select({ n: count() }).from(appointments).where(where),
    ]);
    return { rows, total: tot?.n ?? 0 };
  },

  /** Totais por status e receita (apenas concluidos = realizada; ativos = prevista). */
  async summary(tenantId: string, from: Date, to: Date) {
    return db
      .select({
        status: appointments.status,
        n: count(),
        revenue: sql<string>`coalesce(sum(${appointments.price}), 0)::text`,
      })
      .from(appointments)
      .where(and(eq(appointments.tenantId, tenantId), gte(appointments.startsAt, from), lt(appointments.startsAt, to)))
      .groupBy(appointments.status);
  },

  async revenueByService(tenantId: string, from: Date, to: Date) {
    return db
      .select({ serviceName: appointments.serviceName, n: count(), revenue: sql<string>`coalesce(sum(${appointments.price}), 0)::text` })
      .from(appointments)
      .where(and(eq(appointments.tenantId, tenantId), eq(appointments.status, 'completed'), gte(appointments.startsAt, from), lt(appointments.startsAt, to)))
      .groupBy(appointments.serviceName)
      .orderBy(sql`sum(${appointments.price}) desc`)
      .limit(10);
  },

};
