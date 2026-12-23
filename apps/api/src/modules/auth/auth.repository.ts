import { and, eq, isNull, gt, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client.js';
import { oneTimeTokens, refreshTokens, tenantMembers, users } from '../../db/schema.js';

type Purpose = 'verify_email' | 'reset_password';

export const authRepository = {
  async findUserByEmail(email: string, x: DbOrTx = db) {
    const [u] = await x.select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
    return u ?? null;
  },
  async findUserById(id: string, x: DbOrTx = db) {
    const [u] = await x.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
    return u ?? null;
  },
  async insertUser(v: { email: string; passwordHash: string; fullName: string }, x: DbOrTx = db) {
    const [u] = await x.insert(users).values(v).onConflictDoNothing().returning();
    return u ?? null;
  },
  async updateUser(id: string, v: Partial<typeof users.$inferInsert>, x: DbOrTx = db) {
    const [u] = await x.update(users).set(v).where(eq(users.id, id)).returning();
    return u ?? null;
  },
  async registerFailedLogin(id: string, lockMinutes: number, maxFails: number) {
    await db
      .update(users)
      .set({
        failedLoginCount: sql`${users.failedLoginCount} + 1`,
        lockedUntil: sql`case when ${users.failedLoginCount} + 1 >= ${maxFails} then now() + make_interval(mins => ${lockMinutes}) else ${users.lockedUntil} end`,
      })
      .where(eq(users.id, id));
  },
  async membershipsOf(userId: string) {
    return db.select({ tenantId: tenantMembers.tenantId, role: tenantMembers.role }).from(tenantMembers).where(eq(tenantMembers.userId, userId));
  },

  // ---- one-time tokens
  async insertOneTimeToken(v: { userId: string; purpose: Purpose; tokenHash: Buffer; expiresAt: Date }, x: DbOrTx = db) {
    await x.insert(oneTimeTokens).values(v);
  },
  async invalidateOneTimeTokens(userId: string, purpose: Purpose, x: DbOrTx = db) {
    await x
      .update(oneTimeTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(oneTimeTokens.userId, userId), eq(oneTimeTokens.purpose, purpose), isNull(oneTimeTokens.usedAt)));
  },
  /** Consome atomicamente (uso unico). Retorna userId ou null. */
  async consumeOneTimeToken(tokenHash: Buffer, purpose: Purpose, x: DbOrTx = db) {
    const [t] = await x
      .update(oneTimeTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(oneTimeTokens.tokenHash, tokenHash),
          eq(oneTimeTokens.purpose, purpose),
          isNull(oneTimeTokens.usedAt),
          gt(oneTimeTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: oneTimeTokens.userId });
    return t?.userId ?? null;
  },

  // ---- refresh tokens
  async insertRefresh(v: typeof refreshTokens.$inferInsert, x: DbOrTx = db) {
    await x.insert(refreshTokens).values(v);
  },
  async findRefresh(tokenHash: Buffer) {
    const [t] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash)).limit(1);
    return t ?? null;
  },
  /** Revoga so se ainda ativo (race-safe). true = este chamador venceu. */
  async revokeRefreshIfActive(id: string, replacedBy: string | null, x: DbOrTx = db) {
    const r = await x
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedBy })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return r.length > 0;
  },
  async revokeFamily(familyId: string, x: DbOrTx = db) {
    await x.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  },
  async revokeAllForUser(userId: string, x: DbOrTx = db) {
    await x.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  },
};
