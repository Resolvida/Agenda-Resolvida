import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client.js';
import { billingEvents, invoices, tenants, tenantSubscriptions } from '../../db/schema.js';

export type SubRow = typeof tenantSubscriptions.$inferSelect;

export const billingRepository = {
  async getSubscription(x: DbOrTx, tenantId: string, forUpdate = false) {
    const q = x.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.tenantId, tenantId)).limit(1);
    const [s] = await (forUpdate ? q.for('update') : q);
    return s ?? null;
  },
  async getTenantContact(tenantId: string) {
    const [t] = await db.select({ name: tenants.name, email: tenants.email, phone: tenants.phone }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    return t ?? null;
  },
  async updateSubscription(x: DbOrTx, tenantId: string, set: Partial<typeof tenantSubscriptions.$inferInsert>) {
    await x.update(tenantSubscriptions).set(set).where(eq(tenantSubscriptions.tenantId, tenantId));
  },
  /** true se inseriu; false se o evento ja existia (idempotencia pelo id do provedor). */
  async insertEvent(x: DbOrTx, e: { id: string; tenantId: string | null; eventType: string; subscriptionId: string | null; payload: unknown; createdAt?: Date }) {
    const rows = await x.insert(billingEvents).values({
      id: e.id, tenantId: e.tenantId, eventType: e.eventType, providerSubscriptionId: e.subscriptionId,
      payload: e.payload, ...(e.createdAt && { createdAt: e.createdAt }),
    }).onConflictDoNothing().returning({ id: billingEvents.id });
    return rows.length > 0;
  },
  async latestProcessedEventAt(x: DbOrTx, subscriptionId: string, exceptId: string) {
    const [r] = await x.select({ at: sql<Date | null>`max(${billingEvents.createdAt})` }).from(billingEvents)
      .where(and(eq(billingEvents.providerSubscriptionId, subscriptionId), isNotNull(billingEvents.processedAt), sql`${billingEvents.id} <> ${exceptId}`));
    return r?.at ? new Date(r.at) : null;
  },
  async markProcessed(x: DbOrTx, id: string) {
    await x.update(billingEvents).set({ processedAt: new Date() }).where(eq(billingEvents.id, id));
  },
  async insertInvoice(x: DbOrTx, v: typeof invoices.$inferInsert) {
    await x.insert(invoices).values(v).onConflictDoNothing();
  },
  listInvoices(tenantId: string, limit = 50) {
    return db.select().from(invoices).where(eq(invoices.tenantId, tenantId)).orderBy(desc(invoices.createdAt)).limit(limit);
  },
};
