import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { appointments, professionals, services } from '../../db/schema.js';

export const catalogRepository = {
  // ---- services
  listServices: (tenantId: string) =>
    db.select().from(services).where(and(eq(services.tenantId, tenantId), isNull(services.archivedAt))).orderBy(asc(services.sortOrder), asc(services.name)),
  async getService(tenantId: string, id: string) {
    const [r] = await db.select().from(services).where(and(eq(services.tenantId, tenantId), eq(services.id, id), isNull(services.archivedAt))).limit(1);
    return r ?? null;
  },
  async insertService(v: typeof services.$inferInsert) {
    const [r] = await db.insert(services).values(v).returning();
    return r!;
  },
  async updateService(tenantId: string, id: string, v: Partial<typeof services.$inferInsert>) {
    const [r] = await db.update(services).set(v).where(and(eq(services.tenantId, tenantId), eq(services.id, id), isNull(services.archivedAt))).returning();
    return r ?? null;
  },
  async serviceHasHistory(tenantId: string, id: string) {
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(appointments).where(and(eq(appointments.tenantId, tenantId), eq(appointments.serviceId, id)));
    return (r?.n ?? 0) > 0;
  },
  async deleteService(tenantId: string, id: string) {
    await db.delete(services).where(and(eq(services.tenantId, tenantId), eq(services.id, id)));
  },

  // ---- professionals
  listProfessionals: (tenantId: string) =>
    db.select().from(professionals).where(and(eq(professionals.tenantId, tenantId), isNull(professionals.archivedAt))).orderBy(asc(professionals.createdAt)),
  async getProfessional(tenantId: string, id: string) {
    const [r] = await db.select().from(professionals).where(and(eq(professionals.tenantId, tenantId), eq(professionals.id, id), isNull(professionals.archivedAt))).limit(1);
    return r ?? null;
  },
  async insertProfessional(v: typeof professionals.$inferInsert) {
    const [r] = await db.insert(professionals).values(v).returning();
    return r!;
  },
  async updateProfessional(tenantId: string, id: string, v: Partial<typeof professionals.$inferInsert>) {
    const [r] = await db.update(professionals).set(v).where(and(eq(professionals.tenantId, tenantId), eq(professionals.id, id), isNull(professionals.archivedAt))).returning();
    return r ?? null;
  },
  async professionalHasHistory(tenantId: string, id: string) {
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(appointments).where(and(eq(appointments.tenantId, tenantId), eq(appointments.professionalId, id)));
    return (r?.n ?? 0) > 0;
  },
  async deleteProfessional(tenantId: string, id: string) {
    await db.delete(professionals).where(and(eq(professionals.tenantId, tenantId), eq(professionals.id, id)));
  },
  async countActiveProfessionals(tenantId: string) {
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(professionals).where(and(eq(professionals.tenantId, tenantId), eq(professionals.active, true), isNull(professionals.archivedAt)));
    return r?.n ?? 0;
  },
};
