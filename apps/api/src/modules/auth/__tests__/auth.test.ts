import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASSWORD, build, refreshCookie, registerVerified, tokenFromMail, uniqueEmail, bearer } from '../../../test/helpers.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;
beforeAll(async () => void (app = await build()));
afterAll(async () => void (await app.close()));

const post = (url: string, payload?: unknown, extra: object = {}) => app.inject({ method: 'POST', url: `/api/v1${url}`, payload: payload as object, ...extra });

describe('auth', () => {
  it('register -> bloqueia login nao verificado -> verify -> login -> refresh -> logout', async () => {
    const email = uniqueEmail();
    expect((await post('/auth/register', { email, password: PASSWORD, name: 'Maria Teste' })).statusCode).toBe(202);

    const blocked = await post('/auth/login', { email, password: PASSWORD });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error.code).toBe('EMAIL_NOT_VERIFIED');

    const verified = await post('/auth/verify-email', { token: tokenFromMail(email) });
    expect(verified.statusCode).toBe(200);
    expect(verified.json().accessToken).toBeTruthy();
    // token de uso unico
    expect((await post('/auth/verify-email', { token: tokenFromMail(email) })).statusCode).toBe(400);

    const login = await post('/auth/login', { email, password: PASSWORD });
    expect(login.statusCode).toBe(200);
    const { accessToken } = login.json();
    const rt1 = refreshCookie(login)!;
    expect(login.cookies.find((c) => c.name === 'rt')).toMatchObject({ httpOnly: true, path: '/api/v1/auth' });

    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(accessToken) });
    expect(me.json()).toMatchObject({ user: { email, emailVerified: true }, isMaster: false, memberships: [] });

    const ref = await post('/auth/refresh', undefined, { cookies: { rt: rt1 } });
    expect(ref.statusCode).toBe(200);
    expect(ref.json().accessToken).toBeTruthy();
    const rt2 = refreshCookie(ref)!;
    expect(rt2).not.toBe(rt1);

    const out = await post('/auth/logout', undefined, { cookies: { rt: rt2 } });
    expect(out.statusCode).toBe(204);
    expect((await post('/auth/refresh', undefined, { cookies: { rt: rt2 } })).statusCode).toBe(401);
  });

  it('reuso de refresh revoga a familia inteira', async () => {
    const u = await registerVerified(app);
    const r1 = await post('/auth/refresh', undefined, { cookies: { rt: u.rt } });
    const rt2 = refreshCookie(r1)!;
    const reuse = await post('/auth/refresh', undefined, { cookies: { rt: u.rt } });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe('REFRESH_REUSED');
    // o token novo da mesma familia tambem morreu
    expect((await post('/auth/refresh', undefined, { cookies: { rt: rt2 } })).statusCode).toBe(401);
  });

  it('refresh com Origin estranha e rejeitado (CSRF)', async () => {
    const u = await registerVerified(app);
    const r = await post('/auth/refresh', undefined, { cookies: { rt: u.rt }, headers: { origin: 'https://evil.example' } });
    expect(r.statusCode).toBe(403);
  });

  it('register/forgot nao enumeram e-mails; credenciais invalidas sao genericas', async () => {
    const u = await registerVerified(app);
    const again = await post('/auth/register', { email: u.email, password: PASSWORD, name: 'Outro Nome' });
    expect(again.statusCode).toBe(202);
    expect(again.json()).toEqual({ status: 'verification_sent' });
    expect((await post('/auth/forgot-password', { email: uniqueEmail('nobody') })).statusCode).toBe(202);
    const bad = await post('/auth/login', { email: uniqueEmail('nobody'), password: PASSWORD });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error.code).toBe('INVALID_CREDENTIALS');
  });

  it('forgot -> reset revoga sessoes e troca a senha', async () => {
    const u = await registerVerified(app);
    expect((await post('/auth/forgot-password', { email: u.email })).statusCode).toBe(202);
    const token = tokenFromMail(u.email);
    expect((await post('/auth/reset-password', { token, password: 'nova-senha-456' })).statusCode).toBe(204);
    expect((await post('/auth/reset-password', { token, password: 'outra-senha-789' })).statusCode).toBe(400);
    expect((await post('/auth/refresh', undefined, { cookies: { rt: u.rt } })).statusCode).toBe(401);
    expect((await post('/auth/login', { email: u.email, password: PASSWORD })).statusCode).toBe(401);
    expect((await post('/auth/login', { email: u.email, password: 'nova-senha-456' })).statusCode).toBe(200);
  });

  it('bloqueia a conta apos 5 senhas erradas', async () => {
    const u = await registerVerified(app);
    for (let i = 0; i < 5; i++) await post('/auth/login', { email: u.email, password: 'errada-errada' });
    const r = await post('/auth/login', { email: u.email, password: PASSWORD });
    expect(r.statusCode).toBe(429);
  });

  it('PATCH /me e validacao 422', async () => {
    const u = await registerVerified(app);
    const r = await app.inject({ method: 'PATCH', url: '/api/v1/me', headers: bearer(u.accessToken), payload: { fullName: 'Novo Nome' } });
    expect(r.json().name).toBe('Novo Nome');
    const bad = await post('/auth/register', { email: 'x', password: '123', name: '' });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().error.code).toBe('VALIDATION_ERROR');
    expect((await app.inject({ method: 'GET', url: '/api/v1/me' })).statusCode).toBe(401);
  });

  it('rate limit forte no login (429)', async () => {
    const limited = await build(true);
    const email = uniqueEmail();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await limited.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'x' } })).statusCode;
    expect(last).toBe(429);
    await limited.close();
  });
});
