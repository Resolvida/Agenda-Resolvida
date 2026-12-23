import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { auditLog } from '../../../db/schema.js';
import { bearer, build, createTenant, makeMaster, registerVerified } from '../../../test/helpers.js';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));

const call = (method: 'GET' | 'PUT' | 'PATCH' | 'DELETE', url: string, token: string, payload?: unknown) =>
  app.inject({ method, url: `/api/v1${url}`, headers: bearer(token), payload: payload as object });

describe('admin-master', () => {
  it('usuario comum recebe 403 em todas as rotas /master', async () => {
    const u = await registerVerified(app);
    expect((await call('GET', '/master/accounts', u.accessToken)).statusCode).toBe(403);
    expect((await call('GET', '/master/users', u.accessToken)).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/v1/master/accounts' })).statusCode).toBe(401);
  });

  it('master lista, altera assinatura/owner, promove, exclui e tudo e auditado', async () => {
    const m = await registerVerified(app);
    await makeMaster(m.userId);
    const owner = await registerVerified(app);
    const other = await registerVerified(app);
    const t = await createTenant(app, owner.accessToken);

    const accounts = await call('GET', `/master/accounts?q=${t.slug}`, m.accessToken);
    expect(accounts.statusCode).toBe(200);
    expect(accounts.json().meta).toMatchObject({ page: 1, pageSize: 20, total: 1 });
    expect(accounts.json().data[0]).toMatchObject({ id: t.id, ownerEmail: owner.email, status: 'trial' });
    expect((await call('GET', `/master/users?q=${owner.email}`, m.accessToken)).json().data[0]).toMatchObject({ email: owner.email, tenantsCount: 1 });

    const sub = await call('PATCH', `/master/tenants/${t.id}/subscription`, m.accessToken, { plan: 'pro', status: 'active' });
    expect(sub.json()).toMatchObject({ plan: 'pro', status: 'active' });
    const [a1] = await db.select().from(auditLog).where(eq(auditLog.tenantId, t.id)).orderBy(desc(auditLog.id)).limit(1);
    expect(a1).toMatchObject({ action: 'master.set_subscription', actorUserId: m.userId, actorType: 'master' });

    expect((await call('PUT', `/master/tenants/${t.id}/owner`, m.accessToken, { email: other.email })).statusCode).toBe(204);
    expect((await call('GET', `/tenants/${t.id}`, other.accessToken)).statusCode).toBe(200);
    expect((await call('GET', '/tenants/mine', other.accessToken)).json().data[0].role).toBe('owner');

    // master acessa qualquer tenant
    expect((await call('GET', `/tenants/${t.id}`, m.accessToken)).statusCode).toBe(200);

    // promover/rebaixar
    expect((await call('PUT', `/master/users/${other.userId}/master`, m.accessToken, { enabled: true })).statusCode).toBe(204);
    expect((await call('GET', '/master/users', other.accessToken)).statusCode).toBe(200);
    expect((await call('PUT', `/master/users/${other.userId}/master`, m.accessToken, { enabled: false })).statusCode).toBe(204);

    // regras de exclusao
    expect((await call('DELETE', `/master/users/${m.userId}`, m.accessToken)).json().error.code).toBe('CANNOT_DELETE_SELF');
    await makeMaster(other.userId);
    expect((await call('DELETE', `/master/users/${other.userId}`, m.accessToken)).json().error.code).toBe('CANNOT_DELETE_MASTER');
    expect((await call('PUT', `/master/users/${other.userId}/master`, m.accessToken, { enabled: false })).statusCode).toBe(204);

    const del = await call('DELETE', `/master/users/${other.userId}`, m.accessToken);
    expect(del.json()).toEqual({ deletedTenants: 1 });
    expect((await call('GET', `/tenants/${t.id}`, m.accessToken)).statusCode).toBe(404);

    const t2 = await createTenant(app, owner.accessToken);
    expect((await call('DELETE', `/master/tenants/${t2.id}`, m.accessToken)).statusCode).toBe(204);
    const [a2] = await db.select().from(auditLog).where(eq(auditLog.entityId, t2.id)).orderBy(desc(auditLog.id)).limit(1);
    expect(a2).toMatchObject({ action: 'master.delete_tenant', entityId: t2.id });
  });
});
