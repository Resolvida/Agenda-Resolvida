import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { env } from '../config/env.js';
import { hashPassword } from '../shared/security/password.js';
import { hashToken } from '../shared/security/tokens.js';
import { db, sql as pg } from './client.js';
import * as s from './schema.js';

const DEMO_SLUG = 'demo-studio';
const TZ_OFFSET = '-03:00'; // ponytail: Sao Paulo sem DST; seed so p/ dev

async function upsertUser(email: string, password: string, fullName: string, role: 'user' | 'master') {
  const [existing] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (existing) return existing;
  const [u] = await db
    .insert(s.users)
    .values({ email, passwordHash: await hashPassword(password), fullName, emailVerifiedAt: new Date(), platformRole: role })
    .returning();
  return u!;
}

/** Proximo dia (a partir de amanha) que nao seja domingo, em YYYY-MM-DD. */
function nextOpenDay(): string {
  const d = new Date(Date.now() + 24 * 3600_000);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function seed(): Promise<void> {
  if (env.NODE_ENV === 'production') throw new Error('seed bloqueado em producao');

  await upsertUser(env.MASTER_EMAIL, 'Master@12345', 'Master', 'master');
  const owner = await upsertUser('owner@demo.local', 'Owner@12345', 'Dona Demo', 'user');

  await db.transaction(async (tx) => {
    const [found] = await tx.select().from(s.tenants).where(eq(s.tenants.slug, DEMO_SLUG));
    if (found) return; // idempotente: demo ja existe
    const [tenant] = await tx
      .insert(s.tenants)
      .values({ slug: DEMO_SLUG, name: 'Demo Studio', segment: 'salon', phone: '11999990000', email: 'owner@demo.local', bio: 'Tenant de demonstracao' })
      .returning();
    const tenantId = tenant!.id;
    await tx.insert(s.tenantMembers).values({ tenantId, userId: owner.id, role: 'owner' });
    await tx.insert(s.tenantSettings).values({
      tenantId, bookingMode: 'time', openTime: '09:00', closeTime: '19:00', lunchStart: '12:00', lunchEnd: '13:30', slotIntervalMinutes: 30,
    });
    await tx.insert(s.tenantSubscriptions).values({ tenantId }); // trial 5 dias, plan basic

    const svc = await tx
      .insert(s.services)
      .values([
        { tenantId, name: 'Manicure', durationMinutes: 60, price: '80.00', sortOrder: 1 },
        { tenantId, name: 'Pedicure', durationMinutes: 60, price: '70.00', sortOrder: 2 },
        { tenantId, name: 'Alongamento em fibra', durationMinutes: 120, price: '180.00', sortOrder: 3 },
      ])
      .returning();
    const pros = await tx
      .insert(s.professionals)
      .values([
        { tenantId, name: 'Ana Souza', roleTitle: 'Especialista' },
        { tenantId, name: 'Bia Lima', roleTitle: 'Especialista' },
      ])
      .returning();
    const cls = await tx
      .insert(s.clients)
      .values([
        { tenantId, name: 'Carla Mendes', phone: '11988880001' },
        { tenantId, name: 'Daniela Rocha', phone: '11988880002' },
        { tenantId, name: 'Elisa Prado', phone: '11988880003' },
      ])
      .returning();

    const day = nextOpenDay();
    const slots: [number, number, string][] = [[0, 0, '10:00'], [1, 1, '10:00'], [2, 0, '14:00']]; // [servico, profissional, hora]
    const rows = slots.map(([si, pi, hhmm], i) => {
      const sv = svc[si]!, pr = pros[pi]!, cl = cls[i]!;
      const startsAt = new Date(`${day}T${hhmm}:00${TZ_OFFSET}`);
      return {
        tenantId, serviceId: sv.id, professionalId: pr.id, clientId: cl.id,
        serviceName: sv.name, professionalName: pr.name, clientName: cl.name, clientPhone: cl.phone,
        price: sv.price, durationMinutes: sv.durationMinutes,
        startsAt, endsAt: new Date(startsAt.getTime() + sv.durationMinutes * 60_000),
        manageTokenHash: hashToken(`seed-token-${i}`),
      };
    });
    await tx.insert(s.appointments).values(rows);
  });
  console.log('seed ok: master=%s owner=owner@demo.local tenant=%s', env.MASTER_EMAIL, DEMO_SLUG);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => pg.end());
}
