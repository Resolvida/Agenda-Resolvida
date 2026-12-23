import './env.js';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import * as s from '../db/schema.js';
import { addDays, localParts, weekday } from '../modules/scheduling/engine.js';
import { bearer, createTenant, registerVerified } from './helpers.js';

/** Proxima segunda-feira daqui a >= 14 dias (fuso de SP). */
export function futureMonday(minDays = 14): string {
  let d = addDays(localParts(new Date(), 'America/Sao_Paulo').date, minDays);
  while (weekday(d) !== 1) d = addDays(d, 1);
  return d;
}

/** Tenant via API (owner verificado) + ajustes diretos: abre seg-sab 09-18, sem almoco, N profissionais. */
export async function makeTenant(app: FastifyInstance, o: { pros?: string[]; capacity?: number; mode?: 'time' | 'day'; duration?: number } = {}) {
  const u = await registerVerified(app);
  const t = await createTenant(app, u.accessToken);
  await db.update(s.tenantSettings).set({
    bookingMode: o.mode ?? 'time', openTime: '09:00', closeTime: '18:00', lunchStart: null, lunchEnd: null,
    slotIntervalMinutes: 30, openWeekdays: [1, 2, 3, 4, 5, 6], minNoticeMinutes: 120, maxAdvanceDays: 90,
  }).where(eq(s.tenantSettings.tenantId, t.id));
  const [svc] = await db.update(s.services).set({ capacity: o.capacity ?? 1, durationMinutes: o.duration ?? 60 }).where(eq(s.services.tenantId, t.id)).returning();
  const pros = await db.select().from(s.professionals).where(eq(s.professionals.tenantId, t.id));
  const names = o.pros ?? ['Ana'];
  await db.update(s.professionals).set({ name: names[0]! }).where(eq(s.professionals.id, pros[0]!.id));
  for (const n of names.slice(1)) await db.insert(s.professionals).values({ tenantId: t.id, name: n });
  const all = await db.select().from(s.professionals).where(eq(s.professionals.tenantId, t.id));
  return { ...t, token: u.accessToken, serviceId: svc!.id, pros: all, h: bearer(u.accessToken) };
}
