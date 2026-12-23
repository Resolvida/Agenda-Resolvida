import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { AppError } from '../../shared/errors.js';
import { availabilityQuery, bookBody, rescheduleBody, slugParams, tokenParams } from './booking-public.schemas.js';
import { bookingPublicService as svc } from './booking-public.service.js';

export interface PublicLimits { ipPerMinute: number; bookPerIpPerHour: number; bookPerPhonePerHour: number }
export const defaultLimits: PublicLimits = { ipPerMinute: 60, bookPerIpPerHour: 20, bookPerPhonePerHour: 5 };

type Create = (o: Record<string, unknown>) => (req: FastifyRequest) => Promise<{ isExceeded: boolean }>;

export const bookingPublicRoutes: FastifyPluginAsyncZod<{ limits?: Partial<PublicLimits> }> = async (app, opts) => {
  const lim = { ...defaultLimits, ...opts.limits };
  // createRateLimit permite varios limitadores por request (o hook `rateLimit` roda so um por request).
  // Ausente quando o plugin de rate limit nao foi registrado (testes com rateLimit:false).
  const create = (app as FastifyInstance & { createRateLimit?: Create }).createRateLimit;
  const make = (ns: string, max: number, timeWindow: string, key: (r: FastifyRequest) => string) => {
    if (!create) return [];
    const check = create.call(app, { max, timeWindow, keyGenerator: (r: FastifyRequest) => `${ns}:${key(r)}` });
    return [async (req: FastifyRequest) => {
      if ((await check(req)).isExceeded) throw new AppError(429, 'RATE_LIMITED', 'Muitas requisições. Tente novamente em instantes.');
    }];
  };

  const byIp = (ns: string, max: number, timeWindow: string) => make(`pub-${ns}-ip`, max, timeWindow, (r) => r.ip);
  // por telefone (usa o corpo ja validado => preHandler)
  const byPhone = make('pub-book-phone', lim.bookPerPhonePerHour, '1 hour', (r) => {
    const b = r.body as { phone?: string } | undefined;
    return `${(r.params as { slug?: string }).slug ?? ''}:${b?.phone ?? r.ip}`;
  });

  app.get('/public/:slug', { preHandler: byIp('page', lim.ipPerMinute, '1 minute'), schema: { params: slugParams } }, async (req) => svc.page(req.params.slug));

  app.get('/public/:slug/availability', {
    preHandler: byIp('avail', lim.ipPerMinute, '1 minute'), schema: { params: slugParams, querystring: availabilityQuery },
  }, async (req) => svc.availability(req.params.slug, req.query));

  app.post('/public/:slug/booking', {
    preHandler: [...byIp('book', lim.bookPerIpPerHour, '1 hour'), ...byPhone], schema: { params: slugParams, body: bookBody },
  }, async (req, reply) => reply.status(201).send(await svc.book(req.params.slug, req.body)));

  const tokenRl = byIp('manage', lim.ipPerMinute, '1 minute');
  app.get('/public/booking/:token', { preHandler: tokenRl, schema: { params: tokenParams } }, async (req) => svc.lookup(req.params.token));
  app.post('/public/booking/:token/cancel', { preHandler: tokenRl, schema: { params: tokenParams } }, async (req) => svc.cancel(req.params.token));
  app.post('/public/booking/:token/reschedule', { preHandler: tokenRl, schema: { params: tokenParams, body: rescheduleBody } }, async (req) =>
    svc.reschedule(req.params.token, req.body),
  );
};
