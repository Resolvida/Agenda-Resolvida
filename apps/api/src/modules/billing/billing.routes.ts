import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors.js';
import { requireTenantMember } from '../../plugins/auth.js';
import { PLANS } from './plans.js';
import { billingService as svc } from './billing.service.js';
import { verifySignature } from './webhook.js';

const tenantParams = z.object({ tenantId: z.string().uuid() });
const checkoutBody = z.object({ plan: z.enum(['basic', 'pro', 'enterprise']), method: z.enum(['CARD', 'PIX']), taxId: z.string().max(20).optional() });

export const billingRoutes: FastifyPluginAsyncZod = async (app) => {
  const owner = requireTenantMember('owner');

  app.get('/billing/plans', async () => ({ data: Object.entries(PLANS).map(([id, p]) => ({ id, ...p })) }));
  app.get('/tenants/:tenantId/billing', { preHandler: requireTenantMember(), schema: { params: tenantParams } }, async (req) => svc.status(req.params.tenantId));
  app.get('/tenants/:tenantId/invoices', { preHandler: owner, schema: { params: tenantParams } }, async (req) => ({ data: await svc.invoices(req.params.tenantId) }));
  app.post('/tenants/:tenantId/billing/checkout', { preHandler: owner, schema: { params: tenantParams, body: checkoutBody } }, async (req) =>
    svc.checkout(req.params.tenantId, { email: req.user!.email }, req.body),
  );
  app.post('/tenants/:tenantId/billing/cancel', { preHandler: owner, schema: { params: tenantParams } }, async (req) =>
    svc.cancel(req.params.tenantId, req.user!.id),
  );

  // Webhook em escopo proprio: corpo JSON BRUTO (Buffer) para o HMAC.
  await app.register(async (hook) => {
    hook.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
    hook.post('/webhooks/abacatepay', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req) => {
      const secret = env.ABACATEPAY_WEBHOOK_SECRET;
      if (!secret) throw new AppError(503, 'BILLING_DISABLED', 'Webhook não configurado');
      const raw = req.body as Buffer;
      const sig = (req.headers['x-webhook-signature'] ?? req.headers['x-abacatepay-signature']) as string | undefined;
      if (!Buffer.isBuffer(raw) || !verifySignature(raw, sig, secret)) throw new AppError(401, 'INVALID_SIGNATURE', 'Assinatura inválida');
      let payload: unknown;
      try { payload = JSON.parse(raw.toString('utf8')); } catch { throw new AppError(400, 'BAD_REQUEST', 'JSON inválido'); }
      return svc.handleEvent(payload);
    });
  });
};
