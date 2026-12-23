import '../../../test/env.js';
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { env } from '../../../config/env.js';
import { db } from '../../../db/client.js';
import * as s from '../../../db/schema.js';
import { build } from '../../../test/helpers.js';
import { makeTenant } from '../../../test/scheduling-fixture.js';
import { fakeGateway, setGateway } from '../gateway.js';
import { verifySignature } from '../webhook.js';
import { validTaxId } from '../taxid.js';

const SECRET = 'whsec_test_secret';
let app: FastifyInstance;
beforeAll(async () => {
  app = await build();
  env.ABACATEPAY_WEBHOOK_SECRET = SECRET;
  process.env.ABACATEPAY_PRODUCT_PRO_CARD = 'prod_pro_card';
  process.env.ABACATEPAY_PRODUCT_BASIC_PIX = 'prod_basic_pix';
});
afterAll(async () => void (await app.close()));
afterEach(() => setGateway(undefined));

const sign = (raw: string, secret = SECRET) => createHmac('sha256', secret).update(raw).digest('base64');
const hook = (payload: object, sig?: string, raw = JSON.stringify(payload)) =>
  app.inject({ method: 'POST', url: '/api/v1/webhooks/abacatepay', headers: { 'content-type': 'application/json', 'x-webhook-signature': sig ?? sign(raw) }, payload: raw });
const SUB = (t: { id: string }) => `sub_${t.id}`;
const subOf = async (tenantId: string) => (await db.select().from(s.tenantSubscriptions).where(eq(s.tenantSubscriptions.tenantId, tenantId)))[0]!;
const ev = (t: { id: string }, event: string, over: Record<string, unknown> = {}, sub: Record<string, unknown> = {}, plan = 'pro') => ({
  id: `log_${randomUUID()}`, event,
  data: {
    subscription: { id: SUB(t), method: 'CARD', ...sub },
    checkout: { id: 'ck_1', externalId: `tenant_${t.id}_CARD_20300101`, metadata: { tenantId: t.id, plan } },
    ...over,
  },
});

describe('assinatura do webhook', () => {
  it('verifySignature: base64, hex, tamanho errado e segredo errado', () => {
    const raw = Buffer.from('{"a":1}');
    const mac = () => createHmac('sha256', 'k').update(raw);
    expect(verifySignature(raw, mac().digest('base64'), 'k')).toBe(true);
    expect(verifySignature(raw, mac().digest('hex'), 'k')).toBe(true);
    expect(verifySignature(raw, mac().digest('base64'), 'outro')).toBe(false);
    expect(verifySignature(raw, 'abc', 'k')).toBe(false);
    expect(verifySignature(raw, undefined, 'k')).toBe(false);
    expect(verifySignature(Buffer.from('{"a":2}'), mac().digest('base64'), 'k')).toBe(false);
  });

  it('assinatura invalida => 401 e nada gravado; corpo adulterado => 401', async () => {
    const t = await makeTenant(app);
    const e = ev(t, 'subscription.completed');
    expect((await hook(e, 'assinatura-errada')).statusCode).toBe(401);
    const raw = JSON.stringify(e);
    expect((await hook(e, sign(raw), raw + ' ')).statusCode).toBe(401);
    expect((await subOf(t.id)).status).toBe('trial');
    expect(await db.select().from(s.billingEvents).where(eq(s.billingEvents.id, e.id))).toHaveLength(0);
  });

  it('sem segredo configurado => 503', async () => {
    const keep = env.ABACATEPAY_WEBHOOK_SECRET;
    env.ABACATEPAY_WEBHOOK_SECRET = undefined;
    expect((await hook({ id: 'x', event: 'subscription.completed' })).statusCode).toBe(503);
    env.ABACATEPAY_WEBHOOK_SECRET = keep;
  });
});

describe('processamento', () => {
  it('completed aplica o PLANO do metadata (pro), nao basic; fatura criada; datas do payload', async () => {
    const t = await makeTenant(app);
    const end = '2031-02-01T00:00:00.000Z';
    const e = ev(t, 'subscription.completed', { payment: { id: `pay_${randomUUID()}`, amount: 5990 } }, { currentPeriodEnd: end });
    const r = await hook(e);
    expect(r.json()).toEqual({ received: true, processed: true });
    const sub = await subOf(t.id);
    expect(sub).toMatchObject({ status: 'active', plan: 'pro', providerSubscriptionId: SUB(t), billingMethod: 'CARD' });
    expect(sub.currentPeriodEnd?.toISOString()).toBe(end);
    expect(await db.select().from(s.invoices).where(eq(s.invoices.tenantId, t.id))).toMatchObject([{ amountCents: 5990, status: 'PAID' }]);
  });

  it('idempotente: mesmo event id => processed:false (duplicate), sem reaplicar', async () => {
    const t = await makeTenant(app);
    const e = ev(t, 'subscription.completed', { payment: { id: `pay_${randomUUID()}`, amount: 2990 } }, {}, 'basic');
    expect((await hook(e)).json().processed).toBe(true);
    await db.update(s.tenantSubscriptions).set({ plan: 'enterprise' }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    const again = await hook(e);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ processed: false, reason: 'duplicate' });
    expect((await subOf(t.id)).plan).toBe('enterprise');
    expect(await db.select().from(s.invoices).where(eq(s.invoices.tenantId, t.id))).toHaveLength(1);
  });

  it('entregas simultaneas do mesmo evento: aplica uma vez', async () => {
    const t = await makeTenant(app);
    const e = ev(t, 'subscription.completed', { payment: { id: `pay_${randomUUID()}`, amount: 5990 } });
    const rs = await Promise.all([hook(e), hook(e), hook(e)]);
    expect(rs.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect(rs.filter((r) => r.json().processed).length).toBe(1);
  });

  it('trial_started: usa a data do payload; sem data nao inventa', async () => {
    const t = await makeTenant(app);
    const before = (await subOf(t.id)).trialEndsAt.getTime();
    await hook(ev(t, 'subscription.trial_started'));
    const sub = await subOf(t.id);
    expect(sub).toMatchObject({ status: 'trial', plan: 'pro' });
    expect(sub.trialEndsAt.getTime()).toBe(before); // nada inventado (now+5d)
    const t2 = await makeTenant(app);
    await hook(ev(t2, 'subscription.trial_started', {}, { trialEndsAt: '2031-01-10T00:00:00.000Z' }));
    expect((await subOf(t2.id)).trialEndsAt.toISOString()).toBe('2031-01-10T00:00:00.000Z');
  });

  it('payment_failed => past_due; cancelled => canceled; depois disso eventos velhos nao revivem', async () => {
    const t = await makeTenant(app);
    await hook(ev(t, 'subscription.completed'));
    await hook(ev(t, 'subscription.payment_failed'));
    expect((await subOf(t.id)).status).toBe('past_due');
    await hook(ev(t, 'subscription.cancelled', {}, { currentPeriodEnd: '2031-03-01T00:00:00.000Z' }));
    expect(await subOf(t.id)).toMatchObject({ status: 'canceled' });
    const late = await hook(ev(t, 'subscription.payment_failed'));
    expect(late.json().reason).toBe('stale');
    expect((await subOf(t.id)).status).toBe('canceled');
  });

  it('ordenacao: evento com createdAt mais antigo que um ja processado e ignorado', async () => {
    const t = await makeTenant(app);
    await hook({ ...ev(t, 'subscription.renewed'), createdAt: '2031-01-02T00:00:00Z' });
    const r = await hook({ ...ev(t, 'subscription.payment_failed'), createdAt: '2031-01-01T00:00:00Z' });
    expect(r.json()).toMatchObject({ processed: false, reason: 'stale' });
    expect((await subOf(t.id)).status).toBe('active');
  });

  it('tenant desconhecido: 200, evento registrado sem tenant; ignorado: evento nao tratado', async () => {
    const ghost = { id: randomUUID() };
    const e = ev(ghost, 'subscription.completed');
    expect((await hook(e)).json()).toMatchObject({ processed: false });
    expect((await db.select().from(s.billingEvents).where(eq(s.billingEvents.id, e.id)))[0]?.tenantId).toBeNull();
    expect((await hook({ id: 'log_z', event: 'checkout.completed' })).json()).toMatchObject({ processed: false, reason: 'ignored' });
  });

  it('completa datas via gateway quando o payload nao traz', async () => {
    const t = await makeTenant(app);
    const g = fakeGateway();
    g.subscriptions.set(SUB(t), { id: SUB(t), currentPeriodEnd: '2031-05-05T00:00:00.000Z' });
    setGateway(g);
    await hook(ev(t, 'subscription.renewed'));
    expect((await subOf(t.id)).currentPeriodEnd?.toISOString()).toBe('2031-05-05T00:00:00.000Z');
  });
});

describe('checkout / status / cancelar', () => {
  const url = (t: { id: string }, p: string) => `/api/v1/tenants/${t.id}/${p}`;

  it('sem gateway configurado => 503 BILLING_DISABLED', async () => {
    const t = await makeTenant(app);
    setGateway(null);
    const r = await app.inject({ method: 'POST', url: url(t, 'billing/checkout'), headers: t.h, payload: { plan: 'pro', method: 'CARD' } });
    expect(r.statusCode).toBe(503);
    expect(r.json().error.code).toBe('BILLING_DISABLED');
  });

  it('cria checkout com plano no metadata; recusa se ja ha assinatura ativa; so owner', async () => {
    const t = await makeTenant(app);
    const g = fakeGateway();
    setGateway(g);
    const r = await app.inject({ method: 'POST', url: url(t, 'billing/checkout'), headers: t.h, payload: { plan: 'pro', method: 'CARD', taxId: '529.982.247-25' } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ plan: 'pro', method: 'CARD', url: expect.stringContaining('https://pay.test/') });
    expect(g.calls).toContain('createSubscription:pro:CARD');
    expect((await subOf(t.id)).providerCheckoutId).toBeTruthy();

    expect((await app.inject({ method: 'POST', url: url(t, 'billing/checkout'), headers: t.h, payload: { plan: 'pro', method: 'CARD', taxId: '111' } })).statusCode).toBe(422);
    const other = await makeTenant(app);
    expect((await app.inject({ method: 'POST', url: url(t, 'billing/checkout'), headers: other.h, payload: { plan: 'basic', method: 'PIX' } })).statusCode).toBe(403);

    await db.update(s.tenantSubscriptions).set({ status: 'active', providerSubscriptionId: `sub_Z${t.id}` }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    const dup = await app.inject({ method: 'POST', url: url(t, 'billing/checkout'), headers: t.h, payload: { plan: 'basic', method: 'PIX' } });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe('ALREADY_SUBSCRIBED');
  });

  it('GET billing e cancelar mantem acesso ate o fim do periodo', async () => {
    const t = await makeTenant(app);
    const g = fakeGateway();
    setGateway(g);
    await db.update(s.tenantSubscriptions).set({ status: 'active', providerSubscriptionId: `sub_C${t.id}`, currentPeriodEnd: new Date(Date.now() + 10 * 86_400_000) }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    expect((await app.inject({ method: 'GET', url: url(t, 'billing'), headers: t.h })).json()).toMatchObject({ status: 'active', hasSubscription: true, accessAllowed: true });
    const c = await app.inject({ method: 'POST', url: url(t, 'billing/cancel'), headers: t.h });
    expect(c.json()).toMatchObject({ status: 'canceled', accessAllowed: true });
    expect(g.calls).toContain('cancelSubscription');
  });

  it('GET /billing/plans e publico', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/billing/plans' });
    expect(r.json().data.map((p: { id: string }) => p.id)).toEqual(['basic', 'pro', 'enterprise']);
  });
});

describe('taxid', () => {
  it('valida CPF/CNPJ', () => {
    expect(validTaxId('529.982.247-25')).toBe(true);
    expect(validTaxId('11.222.333/0001-81')).toBe(true);
    expect(validTaxId('111.111.111-11')).toBe(false);
    expect(validTaxId('123')).toBe(false);
  });
});
