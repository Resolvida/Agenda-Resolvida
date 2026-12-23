import '../../../test/env.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import * as s from '../../../db/schema.js';
import { build } from '../../../test/helpers.js';
import { futureMonday, makeTenant } from '../../../test/scheduling-fixture.js';
import { schedulingService } from '../scheduling.service.js';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));
const date = futureMonday();
const body = (t: { serviceId: string }, time: string, n = 1, extra = {}) => ({ serviceId: t.serviceId, name: `Cliente ${n}`, phone: `1198888000${n}`, date, time, ...extra });
const codeOf = (e: unknown) => (e as { code?: string }).code;

describe('double-booking', () => {
  it('2 reservas concorrentes no mesmo horario/profissional => 1 sucesso, 1 SLOT_TAKEN', async () => {
    const t = await makeTenant(app);
    const r = await Promise.allSettled([1, 2].map((n) => schedulingService.create(t.id, body(t, '10:00', n))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const rej = r.find((x) => x.status === 'rejected') as PromiseRejectedResult;
    expect(codeOf(rej.reason)).toBe('SLOT_TAKEN');
  });

  it('10 concorrentes, 2 profissionais => exatamente 2 sucessos', async () => {
    const t = await makeTenant(app, { pros: ['Ana', 'Bia'] });
    const r = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => schedulingService.create(t.id, body(t, '11:00', (i % 9) + 1))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(2);
    const ok = r.flatMap((x) => (x.status === 'fulfilled' ? [x.value.professionalName] : []));
    expect(new Set(ok)).toEqual(new Set(['Ana', 'Bia']));
  });

  it('profissional inativo nao conta e nao recebe agendamento', async () => {
    const t = await makeTenant(app, { pros: ['Ana', 'Bia'] });
    await db.update(s.professionals).set({ active: false }).where(eq(s.professionals.id, t.pros.find((p) => p.name === 'Bia')!.id));
    await schedulingService.create(t.id, body(t, '10:00', 1));
    await expect(schedulingService.create(t.id, body(t, '10:00', 2))).rejects.toMatchObject({ code: 'SLOT_TAKEN' });
  });

  it('turma: capacidade respeitada sob concorrencia', async () => {
    const t = await makeTenant(app, { capacity: 3 });
    const r = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => schedulingService.create(t.id, body(t, '09:00', i + 1))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(3);
  });

  it('modo dia: capacidade por dia', async () => {
    const t = await makeTenant(app, { mode: 'day', capacity: 2 });
    const r = await Promise.allSettled(Array.from({ length: 5 }, (_, i) => schedulingService.create(t.id, { ...body(t, '00:00', i + 1), time: undefined })));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(2);
  });
});

describe('status e reagendamento (dono)', () => {
  it('reativar cancelado revalida conflito', async () => {
    const t = await makeTenant(app);
    const a = await schedulingService.create(t.id, body(t, '10:00', 1));
    await schedulingService.update(t.id, a.id, { status: 'cancelled' });
    await schedulingService.create(t.id, body(t, '10:00', 2));
    await expect(schedulingService.update(t.id, a.id, { status: 'active' })).rejects.toMatchObject({ code: 'SLOT_TAKEN' });
  });

  it('concluir/cancelar funciona com servico inativo', async () => {
    const t = await makeTenant(app);
    const a = await schedulingService.create(t.id, body(t, '10:00', 1));
    await db.update(s.services).set({ active: false }).where(eq(s.services.id, t.serviceId));
    expect((await schedulingService.update(t.id, a.id, { status: 'completed' })).status).toBe('completed');
    const b = await schedulingService.create(t.id, body(t, '12:00', 2)).catch((e) => e);
    expect(codeOf(b)).toBe('SERVICE_NOT_FOUND'); // novo agendamento exige servico ativo
  });

  it('mover para horario ocupado => SLOT_TAKEN; livre => ok; transicao invalida => 409', async () => {
    const t = await makeTenant(app);
    const a = await schedulingService.create(t.id, body(t, '10:00', 1));
    await schedulingService.create(t.id, body(t, '14:00', 2));
    await expect(schedulingService.update(t.id, a.id, { time: '14:30' })).rejects.toMatchObject({ code: 'SLOT_TAKEN' });
    expect((await schedulingService.update(t.id, a.id, { time: '15:00' })).time).toBe('15:00');
    await schedulingService.update(t.id, a.id, { status: 'completed' });
    await expect(schedulingService.update(t.id, a.id, { status: 'cancelled' })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });

  it('preco e nome do servico vem do servidor (snapshot)', async () => {
    const t = await makeTenant(app);
    const a = await schedulingService.create(t.id, { ...body(t, '10:00', 1), price: 0.01, serviceName: 'hack' } as never);
    expect(a).toMatchObject({ serviceName: 'Corte', price: 50 });
  });
});

describe('rotas do dono', () => {
  it('lista, cria, patch e resumo; nao-membro recebe 403', async () => {
    const t = await makeTenant(app);
    const other = await makeTenant(app);
    const post = await app.inject({ method: 'POST', url: `/api/v1/tenants/${t.id}/appointments`, headers: t.h, payload: body(t, '10:00', 1) });
    expect(post.statusCode).toBe(201);
    const id = post.json().id as string;
    const list = await app.inject({ method: 'GET', url: `/api/v1/tenants/${t.id}/appointments?from=${date}&to=${date}`, headers: t.h });
    expect(list.json()).toMatchObject({ meta: { total: 1 }, data: [{ id, time: '10:00', date }] });
    expect((await app.inject({ method: 'PATCH', url: `/api/v1/tenants/${t.id}/appointments/${id}`, headers: t.h, payload: { status: 'completed' } })).statusCode).toBe(200);
    const sum = await app.inject({ method: 'GET', url: `/api/v1/tenants/${t.id}/appointments/summary?from=${date}&to=${date}`, headers: t.h });
    expect(sum.json()).toMatchObject({ counts: { completed: 1, active: 0 }, revenueCompleted: 50 });
    expect((await app.inject({ method: 'GET', url: `/api/v1/tenants/${t.id}/appointments`, headers: other.h })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: `/api/v1/tenants/${t.id}/appointments` })).statusCode).toBe(401);
  });

  it('assinatura vencida bloqueia escrita (402) mas permite leitura', async () => {
    const t = await makeTenant(app);
    await db.update(s.tenantSubscriptions).set({ status: 'expired' }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    expect((await app.inject({ method: 'POST', url: `/api/v1/tenants/${t.id}/appointments`, headers: t.h, payload: body(t, '10:00', 1) })).statusCode).toBe(402);
    expect((await app.inject({ method: 'GET', url: `/api/v1/tenants/${t.id}/appointments`, headers: t.h })).statusCode).toBe(200);
  });
});
