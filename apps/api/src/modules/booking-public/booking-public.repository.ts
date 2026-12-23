import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { professionals, services, tenantSettings, tenants, tenantSubscriptions } from '../../db/schema.js';

export const bookingPublicRepository = {
  async findBySlug(slug: string) {
    const [r] = await db
      .select({ tenant: tenants, settings: tenantSettings, subscription: tenantSubscriptions })
      .from(tenants)
      .innerJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
      .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
      .where(and(eq(tenants.slug, slug), isNull(tenants.deletedAt)))
      .limit(1);
    return r ?? null;
  },
  activeServices: (tenantId: string) =>
    db.select().from(services)
      .where(and(eq(services.tenantId, tenantId), eq(services.active, true), isNull(services.archivedAt)))
      .orderBy(asc(services.sortOrder), asc(services.name)),
  activeProfessionals: (tenantId: string) =>
    db.select().from(professionals)
      .where(and(eq(professionals.tenantId, tenantId), eq(professionals.active, true), isNull(professionals.archivedAt)))
      .orderBy(asc(professionals.name)),
};
