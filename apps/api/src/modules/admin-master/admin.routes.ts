import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requireMaster } from '../../plugins/auth.js';
import { pageQuery } from '../../shared/pagination.js';
import { accountsQuery, masterBody, ownerBody, subscriptionBody, tenantIdParams, userIdParams } from './admin.schemas.js';
import { adminService as svc } from './admin.service.js';

export const adminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', requireMaster);
  const actor = (req: { user: { id: string } | null; ip: string }) => ({ id: req.user!.id, ip: req.ip });

  app.get('/master/accounts', { schema: { querystring: accountsQuery } }, async (req) => svc.accounts(req.query));
  app.get('/master/users', { schema: { querystring: pageQuery } }, async (req) => svc.users(req.query));

  app.patch('/master/tenants/:tenantId/subscription', { schema: { params: tenantIdParams, body: subscriptionBody } }, async (req) =>
    svc.setSubscription(actor(req), req.params.tenantId, req.body),
  );
  app.put('/master/tenants/:tenantId/owner', { schema: { params: tenantIdParams, body: ownerBody } }, async (req, reply) => {
    await svc.setOwner(actor(req), req.params.tenantId, req.body.email);
    return reply.status(204).send();
  });
  app.delete('/master/tenants/:tenantId', { schema: { params: tenantIdParams } }, async (req, reply) => {
    await svc.deleteTenant(actor(req), req.params.tenantId);
    return reply.status(204).send();
  });
  app.put('/master/users/:userId/master', { schema: { params: userIdParams, body: masterBody } }, async (req, reply) => {
    await svc.setMaster(actor(req), req.params.userId, req.body.enabled);
    return reply.status(204).send();
  });
  app.delete('/master/users/:userId', { schema: { params: userIdParams } }, async (req) => svc.deleteUser(actor(req), req.params.userId));
};
