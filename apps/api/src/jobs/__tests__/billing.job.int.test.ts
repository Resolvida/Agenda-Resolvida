import '../../test/env.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import * as s from '../../db/schema.js';
import { build, mails } from '../../test/helpers.js';
import { makeTenant } from '../../test/scheduling-fixture.js';
import { dueStage, runBillingJob } from '../billing.job.js';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));
beforeEach(() => void (mails.length = 0));
const H = 3_600_000;

describe('dueStage', () => {
  it('3 estagios', () => {
    const now = new Date();
    expect([72, 50, 40, 25, 10].map((h) => dueStage(new Date(now.getTime() + h * H), now))).toEqual([1, 1, 2, 2, 3]);
  });
});

describe('billing job', () => {
  it('expira trial vencido sem assinatura; nao expira trial com assinatura', async () => {
    const a = await makeTenant(app), b = await makeTenant(app);
    const past = new Date(Date.now() - H);
    await db.update(s.tenantSubscriptions).set({ trialEndsAt: past }).where(eq(s.tenantSubscriptions.tenantId, a.id));
    await db.update(s.tenantSubscriptions).set({ trialEndsAt: past, providerSubscriptionId: `sub_${b.id}` }).where(eq(s.tenantSubscriptions.tenantId, b.id));
    const r = await runBillingJob();
    expect(r.ran).toBe(true);
    const st = async (id: string) => (await db.select().from(s.tenantSubscriptions).where(eq(s.tenantSubscriptions.tenantId, id)))[0]!.status;
    expect(await st(a.id)).toBe('expired');
    expect(await st(b.id)).toBe('trial');
  });

  it('lembrete: 1 e-mail por estagio, mesmo com execucoes concorrentes; estagio sobe e nao repete', async () => {
    const t = await makeTenant(app);
    await db.update(s.tenantSubscriptions).set({ trialEndsAt: new Date(Date.now() + 60 * H), reminderStage: 0 }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    const owner = (await db.select({ email: s.users.email }).from(s.tenantMembers).innerJoin(s.users, eq(s.users.id, s.tenantMembers.userId)).where(eq(s.tenantMembers.tenantId, t.id)))[0]!.email;
    mails.length = 0; // descarta e-mails de cadastro
    await Promise.all([runBillingJob(), runBillingJob(), runBillingJob()]);
    expect(mails.filter((m) => m.to === owner)).toHaveLength(1);
    await runBillingJob();
    expect(mails.filter((m) => m.to === owner)).toHaveLength(1);
    // aproxima o fim: estagio 3 => novo e-mail
    await db.update(s.tenantSubscriptions).set({ trialEndsAt: new Date(Date.now() + 5 * H) }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    await runBillingJob();
    expect(mails.filter((m) => m.to === owner)).toHaveLength(2);
    expect((await db.select().from(s.tenantSubscriptions).where(eq(s.tenantSubscriptions.tenantId, t.id)))[0]!.reminderStage).toBe(3);
  });
});
