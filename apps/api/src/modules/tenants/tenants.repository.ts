import { and, eq, isNull, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client.js';
import { professionals, services, tenantMembers, tenantSettings, tenantSubscriptions, tenants } from '../../db/schema.js';

export const tenantsRepository = {
  async getMembership(tenantId: string, userId: string) {
    const [m] = await db
      .select({ role: tenantMembers.role })
      .from(tenantMembers)
      .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
      .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId), isNull(tenants.deletedAt)))
      .limit(1);
    return m ?? null;
  },
  async getSubscription(tenantId: string) {
    const [s] = await db.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.tenantId, tenantId)).limit(1);
    return s ?? null;
  },
  async slugExists(slug: string) {
    const [t] = await db.select({ id: tenants.id }).from(tenants).where(and(eq(tenants.slug, slug), isNull(tenants.deletedAt))).limit(1);
    return !!t;
  },
  /** Serializa criacoes concorrentes do mesmo usuario (limite de tenants). */
  async lockUser(tx: DbOrTx, userId: string) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'tenant-create:' + userId}, 0))`);
  },
  async countOwned(tx: DbOrTx, userId: string) {
    const [r] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(tenantMembers)
      .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
      .where(and(eq(tenantMembers.userId, userId), eq(tenantMembers.role, 'owner'), isNull(tenants.deletedAt)));
    return r?.n ?? 0;
  },
  async createAll(
    tx: DbOrTx,
    v: {
      userId: string;
      tenant: typeof tenants.$inferInsert;
      settings: Omit<typeof tenantSettings.$inferInsert, 'tenantId'>;
      professionalName: string;
      service: { name: string; price: string; durationMinutes: number; capacity: number };
    },
  ) {
    const [t] = await tx.insert(tenants).values(v.tenant).returning();
    const tenantId = t!.id;
    await tx.insert(tenantMembers).values({ tenantId, userId: v.userId, role: 'owner' });
    await tx.insert(tenantSettings).values({ ...v.settings, tenantId });
    await tx.insert(tenantSubscriptions).values({ tenantId });
    await tx.insert(professionals).values({ tenantId, name: v.professionalName });
    await tx.insert(services).values({ tenantId, ...v.service });
    return t!;
  },
  async listMine(userId: string) {
    return db
      .select({ tenant: tenants, settings: tenantSettings, subscription: tenantSubscriptions, role: tenantMembers.role })
      .from(tenantMembers)
      .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
      .leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
      .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
      .where(and(eq(tenantMembers.userId, userId), isNull(tenants.deletedAt)))
      .orderBy(tenants.createdAt);
  },
  async getFull(tenantId: string) {
    const [r] = await db
      .select({ tenant: tenants, settings: tenantSettings, subscription: tenantSubscriptions })
      .from(tenants)
      .leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
      .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
      .where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)))
      .limit(1);
    return r ?? null;
  },
  async getSettings(tenantId: string) {
    const [s] = await db.select().from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId)).limit(1);
    return s ?? null;
  },
  async updateTenant(tenantId: string, v: Partial<typeof tenants.$inferInsert>) {
    const [t] = await db.update(tenants).set(v).where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt))).returning();
    return t ?? null;
  },
  async updateSettings(tenantId: string, v: Partial<typeof tenantSettings.$inferInsert>) {
    const [s] = await db.update(tenantSettings).set(v).where(eq(tenantSettings.tenantId, tenantId)).returning();
    return s ?? null;
  },
  async deleteTenant(tx: DbOrTx, tenantId: string) {
    await tx.delete(tenants).where(eq(tenants.id, tenantId));
  },
};
