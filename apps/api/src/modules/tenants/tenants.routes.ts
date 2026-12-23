import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requireAuth, requireTenantAccess, requireTenantMember, requireVerified } from '../../plugins/auth.js';
import { AppError, badRequest } from '../../shared/errors.js';
import { createTenantBody, patchSettingsBody, patchTenantBody, slugQuery } from './tenants.schemas.js';
import { tenantsService as svc } from './tenants.service.js';

export const tenantsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/tenants/slug-available', { schema: { querystring: slugQuery }, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => ({
    available: await svc.slugAvailable(req.query.slug),
  }));

  app.post('/tenants', { onRequest: requireVerified, schema: { body: createTenantBody } }, async (req, reply) =>
    reply.status(201).send(await svc.create(req.user!.id, req.body)),
  );

  app.get('/tenants/mine', { onRequest: requireAuth }, async (req) => ({ data: await svc.listMine(req.user!.id) }));

  app.get('/tenants/:tenantId', { onRequest: requireTenantMember() }, async (req) => svc.get(req.tenantCtx!.tenantId));

  app.patch('/tenants/:tenantId', { onRequest: requireTenantAccess(), schema: { body: patchTenantBody } }, async (req) =>
    svc.update(req.tenantCtx!.tenantId, req.body),
  );

  app.get('/tenants/:tenantId/settings', { onRequest: requireTenantMember() }, async (req) => svc.getSettings(req.tenantCtx!.tenantId));

  app.patch('/tenants/:tenantId/settings', { onRequest: requireTenantAccess(), schema: { body: patchSettingsBody } }, async (req) =>
    svc.updateSettings(req.tenantCtx!.tenantId, req.body),
  );

  app.post('/tenants/:tenantId/logo', { onRequest: requireTenantAccess('owner') }, async (req, reply) => {
    if (!req.isMultipart()) throw badRequest('Envie multipart/form-data com o campo file');
    const file = await req.file();
    if (!file) throw badRequest('Arquivo ausente');
    const buf = await file.toBuffer();
    if (file.file.truncated) throw new AppError(413, 'FILE_TOO_LARGE', 'Imagem maior que 2 MB');
    return reply.status(201).send(await svc.setLogo(req.tenantCtx!.tenantId, file.mimetype, buf));
  });

  app.delete('/tenants/:tenantId/logo', { onRequest: requireTenantAccess('owner') }, async (req, reply) => {
    await svc.removeLogo(req.tenantCtx!.tenantId);
    return reply.status(204).send();
  });

  app.delete('/tenants/:tenantId', { onRequest: requireTenantMember('owner') }, async (req, reply) => {
    await svc.remove(req.tenantCtx!.tenantId, req.user!.id, req.tenantCtx!.role);
    return reply.status(204).send();
  });
};
