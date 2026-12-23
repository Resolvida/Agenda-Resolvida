import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requireTenantAccess, requireTenantMember } from '../../plugins/auth.js';
import { professionalBody, professionalParams, professionalPatch, serviceBody, serviceParams, servicePatch } from './catalog.schemas.js';
import { catalogService as svc } from './catalog.service.js';

export const catalogRoutes: FastifyPluginAsyncZod = async (app) => {
  const read = { onRequest: requireTenantMember() };
  const write = requireTenantAccess();

  app.get('/tenants/:tenantId/services', read, async (req) => ({ data: await svc.listServices(req.tenantCtx!.tenantId) }));
  app.post('/tenants/:tenantId/services', { onRequest: write, schema: { body: serviceBody } }, async (req, reply) =>
    reply.status(201).send(await svc.createService(req.tenantCtx!.tenantId, req.body)),
  );
  app.patch('/tenants/:tenantId/services/:serviceId', { onRequest: write, schema: { params: serviceParams, body: servicePatch } }, async (req) =>
    svc.updateService(req.tenantCtx!.tenantId, req.params.serviceId, req.body),
  );
  app.delete('/tenants/:tenantId/services/:serviceId', { onRequest: write, schema: { params: serviceParams } }, async (req, reply) => {
    await svc.removeService(req.tenantCtx!.tenantId, req.params.serviceId);
    return reply.status(204).send();
  });

  app.get('/tenants/:tenantId/professionals', read, async (req) => ({ data: await svc.listProfessionals(req.tenantCtx!.tenantId) }));
  app.post('/tenants/:tenantId/professionals', { onRequest: write, schema: { body: professionalBody } }, async (req, reply) =>
    reply.status(201).send(await svc.createProfessional(req.tenantCtx!.tenantId, req.body)),
  );
  app.patch('/tenants/:tenantId/professionals/:professionalId', { onRequest: write, schema: { params: professionalParams, body: professionalPatch } }, async (req) =>
    svc.updateProfessional(req.tenantCtx!.tenantId, req.params.professionalId, req.body),
  );
  app.delete('/tenants/:tenantId/professionals/:professionalId', { onRequest: write, schema: { params: professionalParams } }, async (req, reply) => {
    await svc.removeProfessional(req.tenantCtx!.tenantId, req.params.professionalId);
    return reply.status(204).send();
  });
};
