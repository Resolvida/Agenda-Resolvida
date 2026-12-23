import './env.js';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { buildApp } from '../app.js';
import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { setMailer } from '../shared/mail/mailer.js';

export const mails: { to: string; text: string }[] = [];
setMailer({ send: async (m) => void mails.push({ to: m.to, text: m.text ?? m.html }) });

export const build = (rateLimit = false) => buildApp({ rateLimit, logger: false });

export const uniqueEmail = (p = 'u') => `${p}-${randomUUID().slice(0, 8)}@test.local`;
export const PASSWORD = 'senha-segura-123';

export function tokenFromMail(email: string): string {
  const m = [...mails].reverse().find((x) => x.to === email);
  const t = m && /token=([\w-]+)/.exec(m.text)?.[1];
  if (!t) throw new Error(`sem e-mail com token para ${email}`);
  return t;
}

export const refreshCookie = (res: { cookies: { name: string; value: string }[] }) => res.cookies.find((c) => c.name === 'rt')?.value;

export async function registerVerified(app: FastifyInstance, email = uniqueEmail()) {
  const r = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email, password: PASSWORD, name: 'Usuario Teste' } });
  if (r.statusCode !== 202) throw new Error(`register ${r.statusCode} ${r.body}`);
  const v = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token: tokenFromMail(email) } });
  if (v.statusCode !== 200) throw new Error(`verify ${v.statusCode} ${v.body}`);
  const body = v.json();
  return { email, accessToken: body.accessToken as string, userId: body.user.id as string, rt: refreshCookie(v)! };
}

export const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

export async function makeMaster(userId: string) {
  await db.update(users).set({ platformRole: 'master' }).where(eq(users.id, userId));
}

let n = 0;
export const newTenantBody = (over: Record<string, unknown> = {}) => ({
  name: 'Studio Teste',
  slug: `studio-${randomUUID().slice(0, 8)}-${n++}`,
  segment: 'salon',
  phone: '(11) 99999-0000',
  firstService: { name: 'Corte', price: 50, durationMinutes: 30, capacity: 1 },
  ...over,
});

export async function createTenant(app: FastifyInstance, accessToken: string, over: Record<string, unknown> = {}) {
  const r = await app.inject({ method: 'POST', url: '/api/v1/tenants', headers: bearer(accessToken), payload: newTenantBody(over) });
  if (r.statusCode !== 201) throw new Error(`tenant ${r.statusCode} ${r.body}`);
  return r.json() as { id: string; slug: string };
}
