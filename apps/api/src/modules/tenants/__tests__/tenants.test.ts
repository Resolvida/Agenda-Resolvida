import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { bearer, build, createTenant, newTenantBody, registerVerified } from '../../../test/helpers.js';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));

const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, token?: string, payload?: unknown) =>
  app.inject({ method, url: `/api/v1${url}`, headers: token ? bearer(token) : undefined, payload: payload as object });

describe('tenants', () => {
  it('onboarding cria tenant com defaults e aparece em /tenants/mine e /me', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    const mine = (await call('GET', '/tenants/mine', u.accessToken)).json().data;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: t.id, role: 'owner', billing: { status: 'trial', accessAllowed: true }, settings: { openTime: '09:00', closeTime: '18:00' } });
    expect((await call('GET', '/me', u.accessToken)).json().memberships).toEqual([{ tenantId: t.id, role: 'owner' }]);
    const svc = (await call('GET', `/tenants/${t.id}/services`, u.accessToken)).json().data;
    expect(svc[0]).toMatchObject({ name: 'Corte', price: 50 });
    expect((await call('GET', `/tenants/${t.id}/professionals`, u.accessToken)).json().data).toHaveLength(1);
  });

  it('limite de 3 tenants por usuario', async () => {
    const u = await registerVerified(app);
    for (let i = 0; i < 3; i++) await createTenant(app, u.accessToken);
    const r = await call('POST', '/tenants', u.accessToken, newTenantBody());
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('TENANT_LIMIT');
  });

  it('slug unico, reservado e validado', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    const dup = await call('POST', '/tenants', u.accessToken, newTenantBody({ slug: t.slug }));
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe('SLUG_TAKEN');
    for (const s of ['admin', 'login', 'master', 'planos', 'onboarding', 'api']) {
      expect((await call('POST', '/tenants', u.accessToken, newTenantBody({ slug: s }))).json().error.code).toBe('SLUG_TAKEN');
      expect((await call('GET', `/tenants/slug-available?slug=${s}`)).json()).toEqual({ available: false });
    }
    expect((await call('GET', `/tenants/slug-available?slug=${t.slug}`)).json()).toEqual({ available: false });
    expect((await call('GET', '/tenants/slug-available?slug=livre-abc-123')).json()).toEqual({ available: true });
    expect((await call('POST', '/tenants', u.accessToken, newTenantBody({ slug: 'Slug Invalido!' }))).statusCode).toBe(422);
  });

  it('guard: usuario de outro tenant leva 403; sem token 401; id invalido 404', async () => {
    const a = await registerVerified(app);
    const b = await registerVerified(app);
    const t = await createTenant(app, a.accessToken);
    for (const [m, p] of [['GET', ''], ['GET', '/settings'], ['GET', '/services'], ['GET', '/professionals']] as const) {
      expect((await call(m, `/tenants/${t.id}${p}`, b.accessToken)).statusCode).toBe(403);
      expect((await call(m, `/tenants/${t.id}${p}`)).statusCode).toBe(401);
    }
    expect((await call('PATCH', `/tenants/${t.id}`, b.accessToken, { name: 'Hack' })).statusCode).toBe(403);
    expect((await call('POST', `/tenants/${t.id}/services`, b.accessToken, { name: 'x', durationMinutes: 30, price: 1 })).statusCode).toBe(403);
    expect((await call('DELETE', `/tenants/${t.id}`, b.accessToken)).statusCode).toBe(403);
    expect((await call('GET', '/tenants/nao-e-uuid', a.accessToken)).statusCode).toBe(404);
    expect((await call('GET', `/tenants/${t.id}`, a.accessToken)).statusCode).toBe(200);
  });

  it('PATCH tenant (whitelist) e settings (validacao cruzada)', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    const p = await call('PATCH', `/tenants/${t.id}`, u.accessToken, { name: 'Novo Nome', bio: 'ola' });
    expect(p.json()).toMatchObject({ name: 'Novo Nome', bio: 'ola' });
    expect((await call('PATCH', `/tenants/${t.id}`, u.accessToken, { slug: 'x-hack' })).statusCode).toBe(422);
    const s = await call('PATCH', `/tenants/${t.id}/settings`, u.accessToken, { openTime: '08:00', lunchStart: '12:00', lunchEnd: '13:00' });
    expect(s.json()).toMatchObject({ openTime: '08:00', lunchStart: '12:00', lunchEnd: '13:00' });
    expect((await call('PATCH', `/tenants/${t.id}/settings`, u.accessToken, { closeTime: '07:00' })).statusCode).toBe(422);
    expect((await call('PATCH', `/tenants/${t.id}/settings`, u.accessToken, { lunchEnd: null })).statusCode).toBe(422);
  });

  it('logo: valida tipo/assinatura, salva e e servido em /uploads', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const form = (data: Buffer, type: string) => {
      const b = '----x';
      const body = Buffer.concat([
        Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="l.png"\r\nContent-Type: ${type}\r\n\r\n`),
        data,
        Buffer.from(`\r\n--${b}--\r\n`),
      ]);
      return { body, headers: { ...bearer(u.accessToken), 'content-type': `multipart/form-data; boundary=${b}` } };
    };
    const bad = await app.inject({ method: 'POST', url: `/api/v1/tenants/${t.id}/logo`, ...form(Buffer.from('<svg/>'), 'image/svg+xml') });
    expect(bad.statusCode).toBe(415);
    const fake = await app.inject({ method: 'POST', url: `/api/v1/tenants/${t.id}/logo`, ...form(Buffer.from('nao e png'), 'image/png') });
    expect(fake.statusCode).toBe(415);
    const ok = await app.inject({ method: 'POST', url: `/api/v1/tenants/${t.id}/logo`, ...form(png, 'image/png') });
    expect(ok.statusCode).toBe(201);
    const url = ok.json().logoUrl as string;
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
    expect((await call('DELETE', `/tenants/${t.id}/logo`, u.accessToken)).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
  });

  it('exclusao: so owner; some das listas', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    expect((await call('DELETE', `/tenants/${t.id}`, u.accessToken)).statusCode).toBe(204);
    expect((await call('GET', '/tenants/mine', u.accessToken)).json().data).toHaveLength(0);
  });

  it('catalogo: CRUD, validacao e desativar quando ha historico', async () => {
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    const c = await call('POST', `/tenants/${t.id}/services`, u.accessToken, { name: 'Barba', durationMinutes: 20, price: 30.5 });
    expect(c.statusCode).toBe(201);
    const id = c.json().id;
    expect(c.json()).toMatchObject({ price: 30.5, capacity: 1, active: true });
    expect((await call('POST', `/tenants/${t.id}/services`, u.accessToken, { name: 'x', durationMinutes: 1, price: -1 })).statusCode).toBe(422);
    expect((await call('PATCH', `/tenants/${t.id}/services/${id}`, u.accessToken, { price: 40 })).json().price).toBe(40);
    expect((await call('DELETE', `/tenants/${t.id}/services/${id}`, u.accessToken)).statusCode).toBe(204);
    expect((await call('DELETE', `/tenants/${t.id}/services/${id}`, u.accessToken)).statusCode).toBe(404);

    // profissional: nao remove o ultimo ativo
    const pros = (await call('GET', `/tenants/${t.id}/professionals`, u.accessToken)).json().data;
    expect((await call('DELETE', `/tenants/${t.id}/professionals/${pros[0].id}`, u.accessToken)).statusCode).toBe(409);
    const p2 = (await call('POST', `/tenants/${t.id}/professionals`, u.accessToken, { name: 'Joao', phone: '(11) 98888-7777' })).json();
    expect(p2.phone).toBe('11988887777');
    expect((await call('DELETE', `/tenants/${t.id}/professionals/${pros[0].id}`, u.accessToken)).statusCode).toBe(204);
  });

  it('assinatura expirada bloqueia escrita (402) mas permite leitura', async () => {
    const { db } = await import('../../../db/client.js');
    const { tenantSubscriptions } = await import('../../../db/schema.js');
    const { eq } = await import('drizzle-orm');
    const u = await registerVerified(app);
    const t = await createTenant(app, u.accessToken);
    await db.update(tenantSubscriptions).set({ status: 'canceled', currentPeriodEnd: new Date(Date.now() + 86400_000) }).where(eq(tenantSubscriptions.tenantId, t.id));
    expect((await call('PATCH', `/tenants/${t.id}`, u.accessToken, { bio: 'ok' })).statusCode).toBe(200);
    await db.update(tenantSubscriptions).set({ currentPeriodEnd: new Date(Date.now() - 1000) }).where(eq(tenantSubscriptions.tenantId, t.id));
    const w = await call('PATCH', `/tenants/${t.id}`, u.accessToken, { bio: 'x' });
    expect(w.statusCode).toBe(402);
    expect(w.json().error.code).toBe('SUBSCRIPTION_REQUIRED');
    expect((await call('GET', `/tenants/${t.id}`, u.accessToken)).statusCode).toBe(200);
  });
});
