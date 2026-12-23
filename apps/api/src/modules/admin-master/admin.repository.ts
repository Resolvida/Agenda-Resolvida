import { and, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type DbOrTx } from '../../db/client.js';
import { tenantMembers, tenantSubscriptions, tenants, users } from '../../db/schema.js';

const like = (q: string) => `%${q.replace(/[%_\\]/g, '\\$&')}%`;

export const adminRepository = {
  async listAccounts(p: { q?: string; status?: string; limit: number; offset: number }) {
    const owner = alias(users, 'owner');
    const conds: SQL[] = [isNull(tenants.deletedAt)];
    if (p.q) conds.push(or(ilike(tenants.name, like(p.q)), ilike(sql`${tenants.slug}::text`, like(p.q)), ilike(sql`${owner.email}::text`, like(p.q)))!);
    if (p.status) conds.push(eq(tenantSubscriptions.status, p.status as never));
    const where = and(...conds);
    const base = () =>
      db
        .select({
          id: tenants.id,
          slug: tenants.slug,
          name: tenants.name,
          createdAt: tenants.createdAt,
          ownerId: owner.id,
          ownerEmail: owner.email,
          ownerName: owner.fullName,
          plan: tenantSubscriptions.plan,
          status: tenantSubscriptions.status,
          trialEndsAt: tenantSubscriptions.trialEndsAt,
          currentPeriodEnd: tenantSubscriptions.currentPeriodEnd,
          appointmentsCount: sql<number>`(select count(*)::int from appointments a where a.tenant_id = ${tenants.id})`,
        })
        .from(tenants)
        .leftJoin(tenantMembers, and(eq(tenantMembers.tenantId, tenants.id), eq(tenantMembers.role, 'owner')))
        .leftJoin(owner, eq(owner.id, tenantMembers.userId))
        .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
        .where(where);
    const [rows, [c]] = await Promise.all([
      base().orderBy(desc(tenants.createdAt)).limit(p.limit).offset(p.offset),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(tenants)
        .leftJoin(tenantMembers, and(eq(tenantMembers.tenantId, tenants.id), eq(tenantMembers.role, 'owner')))
        .leftJoin(owner, eq(owner.id, tenantMembers.userId))
        .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
        .where(where),
    ]);
    return { rows, total: c?.n ?? 0 };
  },

  async listUsers(p: { q?: string; limit: number; offset: number }) {
    const where = and(isNull(users.deletedAt), p.q ? or(ilike(sql`${users.email}::text`, like(p.q)), ilike(users.fullName, like(p.q))) : undefined);
    const [rows, [c]] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.fullName,
          emailVerified: sql<boolean>`${users.emailVerifiedAt} is not null`,
          platformRole: users.platformRole,
          createdAt: users.createdAt,
          lastSignInAt: users.lastSignInAt,
          tenantsCount: sql<number>`(select count(*)::int from tenant_members m where m.user_id = ${users.id})`,
        })
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(p.limit)
        .offset(p.offset),
      db.select({ n: sql<number>`count(*)::int` }).from(users).where(where),
    ]);
    return { rows, total: c?.n ?? 0 };
  },

  async getTenant(tenantId: string, x: DbOrTx = db) {
    const [t] = await x.select().from(tenants).where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt))).limit(1);
    return t ?? null;
  },
  async getUser(userId: string, x: DbOrTx = db) {
    const [u] = await x.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt))).limit(1);
    return u ?? null;
  },
  async getUserByEmail(email: string, x: DbOrTx = db) {
    const [u] = await x.select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
    return u ?? null;
  },
  async getSubscription(tenantId: string, x: DbOrTx = db) {
    const [s] = await x.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.tenantId, tenantId)).limit(1);
    return s ?? null;
  },
  async updateSubscription(tenantId: string, v: Partial<typeof tenantSubscriptions.$inferInsert>, x: DbOrTx = db) {
    const [s] = await x.update(tenantSubscriptions).set(v).where(eq(tenantSubscriptions.tenantId, tenantId)).returning();
    return s ?? null;
  },
  async setOwner(tx: DbOrTx, tenantId: string, userId: string) {
    await tx.update(tenantMembers).set({ role: 'admin' }).where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.role, 'owner')));
    await tx
      .insert(tenantMembers)
      .values({ tenantId, userId, role: 'owner' })
      .onConflictDoUpdate({ target: [tenantMembers.tenantId, tenantMembers.userId], set: { role: 'owner' } });
  },
  async countMasters(tx: DbOrTx = db) {
    const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(users).where(and(eq(users.platformRole, 'master'), isNull(users.deletedAt)));
    return r?.n ?? 0;
  },
  async setPlatformRole(userId: string, role: 'user' | 'master', tx: DbOrTx = db) {
    await tx.update(users).set({ platformRole: role }).where(eq(users.id, userId));
  },
  async ownedTenantIds(userId: string, tx: DbOrTx = db) {
    const r = await tx.select({ id: tenantMembers.tenantId }).from(tenantMembers).where(and(eq(tenantMembers.userId, userId), eq(tenantMembers.role, 'owner')));
    return r.map((x) => x.id);
  },
  async deleteTenant(tenantId: string, tx: DbOrTx = db) {
    await tx.delete(tenants).where(eq(tenants.id, tenantId));
  },
  async deleteUser(userId: string, tx: DbOrTx = db) {
    await tx.delete(users).where(eq(users.id, userId));
  },
};
