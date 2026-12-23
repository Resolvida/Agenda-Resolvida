import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requireTenantAccess, requireTenantMember } from '../../plugins/auth.js';
import { apptParams, createBody, listQuery, patchBody, summaryQuery, tenantParams } from './scheduling.schemas.js';
import { schedulingService as svc } from './scheduling.service.js';

export const schedulingRoutes: FastifyPluginAsyncZod = async (app) => {
  const read = requireTenantMember();
  const write = requireTenantAccess();

  app.get('/tenants/:tenantId/appointments', { preHandler: read, schema: { params: tenantParams, querystring: listQuery } }, async (req) =>
    svc.list(req.params.tenantId, req.query),
  );
  app.get('/tenants/:tenantId/appointments/summary', { preHandler: read, schema: { params: tenantParams, querystring: summaryQuery } }, async (req) =>
    svc.summary(req.params.tenantId, req.query),
  );
  app.get('/tenants/:tenantId/appointments/:appointmentId', { preHandler: read, schema: { params: apptParams } }, async (req) =>
    svc.get(req.params.tenantId, req.params.appointmentId),
  );
  app.post('/tenants/:tenantId/appointments', { preHandler: write, schema: { params: tenantParams, body: createBody } }, async (req, reply) =>
    reply.status(201).send(await svc.create(req.params.tenantId, req.body)),
  );
  app.patch('/tenants/:tenantId/appointments/:appointmentId', { preHandler: write, schema: { params: apptParams, body: patchBody } }, async (req) =>
    svc.update(req.params.tenantId, req.params.appointmentId, req.body),
  );
};
