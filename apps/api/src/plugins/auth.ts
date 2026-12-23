import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verifyAccessToken } from '../shared/jwt.js';
import { forbidden, notFound, unauthorized, AppError } from '../shared/errors.js';
import { subscriptionAllows } from '../shared/access.js';
import { authRepository } from '../modules/auth/auth.repository.js';
import { tenantsRepository } from '../modules/tenants/tenants.repository.js';

export type AuthUser = { id: string; email: string };
export type TenantCtx = { tenantId: string; role: 'owner' | 'admin' | 'master' };

declare module 'fastify' {
  interface FastifyRequest {
    /** Preenchido por requireAuth (JWT valido). */
    user: AuthUser | null;
    /** Preenchido por requireTenantMember. */
    tenantCtx: TenantCtx | null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Decora request.user e decodifica o Bearer (sem rejeitar; rejeicao e dos guards). */
export function registerAuth(app: FastifyInstance) {
  app.decorateRequest('user', null);
  app.decorateRequest('tenantCtx', null);
  app.addHook('onRequest', async (req) => {
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) req.user = await verifyAccessToken(h.slice(7));
  });
}

export async function requireAuth(req: FastifyRequest) {
  if (!req.user) throw unauthorized();
}

/** Usuario existe, nao foi removido e tem e-mail verificado (le o banco). */
export async function requireVerified(req: FastifyRequest) {
  await requireAuth(req);
  const u = await authRepository.findUserById(req.user!.id);
  if (!u) throw unauthorized();
  if (!u.emailVerifiedAt) throw forbidden('Confirme seu e-mail', 'EMAIL_NOT_VERIFIED');
}

export async function requireMaster(req: FastifyRequest) {
  await requireAuth(req);
  const u = await authRepository.findUserById(req.user!.id);
  if (!u) throw unauthorized();
  if (u.platformRole !== 'master') throw forbidden();
}

/**
 * Exige membership no :tenantId (master passa como 'master'). Nao-membro => 403.
 * role='owner' restringe a owners (e master).
 */
export function requireTenantMember(role?: 'owner') {
  return async (req: FastifyRequest) => {
    await requireVerified(req);
    const tenantId = (req.params as { tenantId?: string }).tenantId;
    if (!tenantId || !UUID.test(tenantId)) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    const [m, u] = await Promise.all([
      tenantsRepository.getMembership(tenantId, req.user!.id),
      authRepository.findUserById(req.user!.id),
    ]);
    if (u?.platformRole === 'master') {
      req.tenantCtx = { tenantId, role: m?.role ?? 'master' };
      return;
    }
    if (!m || (role === 'owner' && m.role !== 'owner')) throw forbidden('Sem permissao neste negocio');
    req.tenantCtx = { tenantId, role: m.role };
  };
}

/** Membership + assinatura vigente (402 SUBSCRIPTION_REQUIRED). Use em rotas de escrita. */
export const requireTenantAccess = (role?: 'owner') => {
  const member = requireTenantMember(role);
  return async (req: FastifyRequest) => {
    await member(req);
    const sub = await tenantsRepository.getSubscription(req.tenantCtx!.tenantId);
    if (!subscriptionAllows(sub)) {
      throw new AppError(402, 'SUBSCRIPTION_REQUIRED', 'Assinatura necessaria para esta acao');
    }
  };
};
