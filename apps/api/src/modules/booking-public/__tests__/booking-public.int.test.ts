import '../../../test/env.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import * as s from '../../../db/schema.js';
import { registerErrorHandler } from '../../../shared/error-handler.js';
import { build } from '../../../test/helpers.js';
import { futureMonday, makeTenant } from '../../../test/scheduling-fixture.js';
import { bookingPublicRoutes } from '../booking-public.routes.js';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));
const date = futureMonday();
const P = '/api/v1/public';

const book = (slug: string, t: { serviceId: string }, over: Record<string, unknown> = {}) =>
  app.inject({ method: 'POST', url: `${P}/${slug}/booking`, payload: { serviceId: t.serviceId, name: 'Maria Silva', phone: '(11) 97777-0001', date, time: '10:00', ...over } });

describe('pagina e disponibilidade', () => {
  it('pagina publica sem dados sensiveis; availability devolve so slots livres', async () => {
    const t = await makeTenant(app);
    const page = await app.inject({ method: 'GET', url: `${P}/${t.slug}` });
    expect(page.statusCode).toBe(200);
    const pj = page.json();
    expect(pj.canBook).toBe(true);
    expect(pj.services[0]).toMatchObject({ name: 'Corte', price: 50 });
    expect(JSON.stringify(pj)).not.toMatch(/subscription|password|email/i);

    const q = `date=${date}&serviceId=${t.serviceId}`;
    const a1 = (await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?${q}` })).json();
    expect(a1.mode).toBe('time');
    expect(a1.slots).toContain('10:00');
    expect(a1.slots).not.toContain('17:30'); // 60 min, fecha as 18:00
    await book(t.slug, t);
    const a2 = (await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?${q}` })).json();
    expect(a2.slots).not.toContain('10:00');
    expect(a2.slots).not.toContain('09:30'); // sobrepoe
    expect(a2.slots).toContain('09:00');
    // domingo fechado
    const sunday = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?date=${sunday}&serviceId=${t.serviceId}` })).json().slots).toEqual([]);
  });

  it('fechamento (closure) zera o dia; sem acesso => 402 e canBook=false', async () => {
    const t = await makeTenant(app);
    await db.insert(s.tenantClosures).values({ tenantId: t.id, date });
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?date=${date}&serviceId=${t.serviceId}` })).json().slots).toEqual([]);
    await db.update(s.tenantSubscriptions).set({ status: 'trial', trialEndsAt: new Date(Date.now() - 1000) }).where(eq(s.tenantSubscriptions.tenantId, t.id));
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}` })).json().canBook).toBe(false);
    expect((await book(t.slug, t)).statusCode).toBe(402);
    expect((await app.inject({ method: 'GET', url: `${P}/nao-existe-xyz` })).statusCode).toBe(404);
  });

  it('modo dia devolve vagas restantes', async () => {
    const t = await makeTenant(app, { mode: 'day', capacity: 2 });
    const q = `date=${date}&serviceId=${t.serviceId}`;
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?${q}` })).json()).toMatchObject({ mode: 'day', remaining: 2 });
    expect((await book(t.slug, t, { time: undefined })).statusCode).toBe(201);
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?${q}` })).json().remaining).toBe(1);
  });
});

describe('agendar e gerenciar por token', () => {
  it('book devolve manageToken; nao sobrescreve nome do cliente; preco do servidor', async () => {
    const t = await makeTenant(app, { pros: ['Ana', 'Bia'] });
    const r1 = await book(t.slug, t, { name: 'Maria Silva', price: 1 });
    expect(r1.statusCode).toBe(201);
    expect(r1.json().manageToken).toMatch(/^[\w-]{40,}$/);
    expect(r1.json().appointment).toMatchObject({ price: 50, time: '10:00', date });
    expect(JSON.stringify(r1.json())).not.toMatch(/97777/); // sem telefone na resposta
    const r2 = await book(t.slug, t, { name: 'Impostora', time: '12:00' });
    expect(r2.statusCode).toBe(201);
    const [c] = await db.select().from(s.clients).where(eq(s.clients.tenantId, t.id));
    expect(c!.name).toBe('Maria Silva');
  });

  it('limite de agendamentos ativos por telefone => 429 TOO_MANY_BOOKINGS (concorrente inclusive)', async () => {
    const t = await makeTenant(app, { pros: ['Ana', 'Bia', 'Cris', 'Dani', 'Eva', 'Fe'] });
    const times = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00'];
    const rs = await Promise.all(times.map((time) => book(t.slug, t, { time })));
    expect(rs.filter((r) => r.statusCode === 201)).toHaveLength(3);
    expect(rs.filter((r) => r.statusCode === 429 && r.json().error.code === 'TOO_MANY_BOOKINGS')).toHaveLength(3);
  });

  it('consulta, cancela e reagenda por token; token errado => 404; sem enumeracao por telefone', async () => {
    const t = await makeTenant(app);
    const { manageToken } = (await book(t.slug, t)).json();
    const got = await app.inject({ method: 'GET', url: `${P}/booking/${manageToken}` });
    expect(got.json()).toMatchObject({ canChange: true, appointment: { time: '10:00', status: 'active' } });
    expect((await app.inject({ method: 'GET', url: `${P}/booking/${'x'.repeat(43)}` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `${P}/${t.slug}/appointments/lookup`, payload: { phone: '11977770001' } })).statusCode).toBe(404);

    const re = await app.inject({ method: 'POST', url: `${P}/booking/${manageToken}/reschedule`, payload: { date, time: '15:00' } });
    expect(re.json()).toMatchObject({ time: '15:00' });
    const cancel = await app.inject({ method: 'POST', url: `${P}/booking/${manageToken}/cancel` });
    expect(cancel.json().status).toBe('cancelled');
    expect((await app.inject({ method: 'POST', url: `${P}/booking/${manageToken}/cancel` })).statusCode).toBe(404);
    // horario liberado
    expect((await app.inject({ method: 'GET', url: `${P}/${t.slug}/availability?date=${date}&serviceId=${t.serviceId}` })).json().slots).toContain('15:00');
  });

  it('regra de antecedencia: <2h => TOO_LATE; modo dia: so ate o dia anterior', async () => {
    const t = await makeTenant(app);
    const { manageToken } = (await book(t.slug, t)).json();
    // finge "agora" = 1h antes do agendamento
    const { bookingPublicService } = await import('../booking-public.service.js');
    const start = new Date(`${date}T10:00:00-03:00`);
    await expect(bookingPublicService.cancel(manageToken, new Date(start.getTime() - 3_600_000))).rejects.toMatchObject({ code: 'TOO_LATE' });
    await expect(bookingPublicService.reschedule(manageToken, { date, time: '16:00' }, new Date(start.getTime() - 3_600_000))).rejects.toMatchObject({ code: 'TOO_LATE' });
    expect((await bookingPublicService.cancel(manageToken, new Date(start.getTime() - 3 * 3_600_000))).status).toBe('cancelled');

    const d = await makeTenant(app, { mode: 'day', capacity: 2 });
    const { manageToken: dt } = (await book(d.slug, d, { time: undefined })).json();
    const sameDay = new Date(`${date}T08:00:00-03:00`);
    await expect(bookingPublicService.cancel(dt, sameDay)).rejects.toMatchObject({ code: 'TOO_LATE' });
  });

  it('validacao: telefone/nome/hora fora do expediente', async () => {
    const t = await makeTenant(app);
    expect((await book(t.slug, t, { phone: '123' })).statusCode).toBe(422);
    expect((await book(t.slug, t, { time: '20:00' })).json().error.code).toBe('INVALID_SLOT');
    expect((await book(t.slug, t, { time: '10:15' })).json().error.code).toBe('INVALID_SLOT'); // fora da grade
    expect((await book(t.slug, t, { date: '2020-01-06' })).json().error.code).toBe('INVALID_SLOT');
  });
});

describe('rate limit publico', () => {
  it('por IP e por telefone (429)', async () => {
    const t = await makeTenant(app);
    const mini = Fastify({ logger: false });
    mini.setValidatorCompiler(validatorCompiler);
    mini.setSerializerCompiler(serializerCompiler);
    registerErrorHandler(mini);
    await mini.register(rateLimit, { global: false });
    await mini.register(bookingPublicRoutes, { prefix: '/api/v1', limits: { ipPerMinute: 3, bookPerIpPerHour: 100, bookPerPhonePerHour: 2 } });
    const post = (phone: string, time: string) => mini.inject({ method: 'POST', url: `${P}/${t.slug}/booking`, payload: { serviceId: t.serviceId, name: 'Maria', phone, date, time } });
    const a = await post('11966660001', '09:00');
    const b = await post('11966660001', '11:00');
    const c = await post('11966660001', '13:00');
    expect([a.statusCode, b.statusCode, c.statusCode]).toEqual([201, 201, 429]);
    expect(c.json().error.code).toBe('RATE_LIMITED');
    expect((await post('11966660002', '15:00')).statusCode).toBe(201); // outro telefone ainda passa
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await mini.inject({ method: 'GET', url: `${P}/${t.slug}` })).statusCode);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    await mini.close();
  });
});
