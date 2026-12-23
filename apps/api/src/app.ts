import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler, type FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { mkdirSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { env } from './config/env.js';
import { db } from './db/client.js';
import { adminRoutes } from './modules/admin-master/index.js';
import { authRoutes } from './modules/auth/index.js';
import { billingRoutes } from './modules/billing/index.js';
import { bookingPublicRoutes } from './modules/booking-public/index.js';
import { catalogRoutes } from './modules/catalog/index.js';
import { schedulingRoutes } from './modules/scheduling/index.js';
import { tenantsRoutes } from './modules/tenants/index.js';
import { registerAuth } from './plugins/auth.js';
import { registerErrorHandler } from './shared/error-handler.js';
import { loggerOptions } from './shared/logger.js';
import { uploadRoot } from './shared/storage.js';

/** Modulos de negocio, todos montados sob /api/v1. Novos modulos entram aqui. */
const modules: FastifyPluginAsyncZod[] = [
  authRoutes,
  tenantsRoutes,
  catalogRoutes,
  adminRoutes,
  schedulingRoutes,
  bookingPublicRoutes,
  billingRoutes,
];

export type BuildOptions = { rateLimit?: boolean; logger?: boolean };

export async function buildApp(opts: BuildOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger === false ? false : loggerOptions,
    trustProxy: env.NODE_ENV === 'production',
    bodyLimit: 1024 * 1024,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  await app.register(cors, { origin: env.WEB_ORIGIN, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 5 } });
  if (opts.rateLimit !== false) await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });

  mkdirSync(uploadRoot(), { recursive: true });
  await app.register(fastifyStatic, { root: uploadRoot(), prefix: '/uploads/', decorateReply: false });

  registerAuth(app);

  await app.register(
    async (api) => {
      api.get('/health', async (_req, reply) => {
        try {
          await db.execute(sql`select 1`);
          return { status: 'ok' };
        } catch {
          return reply.status(503).send({ error: { code: 'DB_UNAVAILABLE', message: 'Banco indisponivel' } });
        }
      });
      for (const m of modules) await api.register(m);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
