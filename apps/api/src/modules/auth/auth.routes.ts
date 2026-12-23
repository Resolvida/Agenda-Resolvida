import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../plugins/auth.js';
import { forbidden } from '../../shared/errors.js';
import { changePasswordBody, emailBody, loginBody, patchMeBody, registerBody, resetBody, tokenBody } from './auth.schemas.js';
import { authService as svc } from './auth.service.js';

const COOKIE = 'rt';
const COOKIE_PATH = '/api/v1/auth';
const strong = { rateLimit: { max: 10, timeWindow: '1 minute' } };
const medium = { rateLimit: { max: 5, timeWindow: '1 minute' } };

const info = (req: FastifyRequest) => ({ ip: req.ip, userAgent: req.headers['user-agent'] ?? null });

function setRefreshCookie(reply: FastifyReply, token: string) {
  reply.setCookie(COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400,
  });
}
const clearRefreshCookie = (reply: FastifyReply) => reply.clearCookie(COOKIE, { path: COOKIE_PATH });

/** CSRF: refresh/logout usam cookie, entao exigem Origin da allowlist quando presente. */
function checkOrigin(req: FastifyRequest) {
  const o = req.headers.origin;
  if (o && o !== env.WEB_ORIGIN) throw forbidden('Origem nao permitida', 'BAD_ORIGIN');
}

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post('/auth/register', { schema: { body: registerBody }, config: medium }, async (req, reply) =>
    reply.status(202).send(await svc.register(req.body)),
  );

  app.post('/auth/verify-email', { schema: { body: tokenBody }, config: strong }, async (req, reply) => {
    const { refreshToken, ...out } = await svc.verifyEmail(req.body.token, info(req));
    setRefreshCookie(reply, refreshToken);
    return out;
  });

  app.post('/auth/resend-verification', { schema: { body: emailBody }, config: medium }, async (req, reply) => {
    await svc.resendVerification(req.body.email);
    return reply.status(202).send({ status: 'verification_sent' });
  });

  app.post('/auth/login', { schema: { body: loginBody }, config: strong }, async (req, reply) => {
    const { refreshToken, ...out } = await svc.login(req.body, info(req));
    setRefreshCookie(reply, refreshToken);
    return out;
  });

  app.post('/auth/refresh', { config: strong }, async (req, reply) => {
    checkOrigin(req);
    try {
      const { refreshToken, ...out } = await svc.refresh(req.cookies[COOKIE], info(req));
      setRefreshCookie(reply, refreshToken);
      return out;
    } catch (err) {
      clearRefreshCookie(reply);
      throw err;
    }
  });

  app.post('/auth/logout', async (req, reply) => {
    checkOrigin(req);
    await svc.logout(req.cookies[COOKIE]);
    clearRefreshCookie(reply);
    return reply.status(204).send();
  });

  app.post('/auth/forgot-password', { schema: { body: emailBody }, config: medium }, async (req, reply) => {
    await svc.forgotPassword(req.body.email);
    return reply.status(202).send({ status: 'reset_sent' });
  });

  app.post('/auth/reset-password', { schema: { body: resetBody }, config: strong }, async (req, reply) => {
    await svc.resetPassword(req.body.token, req.body.password);
    return reply.status(204).send();
  });

  app.post('/auth/change-password', { onRequest: requireAuth, schema: { body: changePasswordBody }, config: strong }, async (req, reply) => {
    await svc.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
    clearRefreshCookie(reply);
    return reply.status(204).send();
  });

  app.get('/me', { onRequest: requireAuth }, async (req) => svc.me(req.user!.id));

  app.patch('/me', { onRequest: requireAuth, schema: { body: patchMeBody } }, async (req) => svc.updateMe(req.user!.id, req.body));
};
