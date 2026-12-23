import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { AppError, zodDetails } from './errors.js';

type Body = { error: { code: string; message: string; details?: unknown } };

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    let status = 500;
    let body: Body = { error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor' } };

    if (err instanceof AppError) {
      status = err.status;
      body = { error: { code: err.code, message: err.message, ...(err.details !== undefined && { details: err.details }) } };
    } else if (err instanceof ZodError) {
      status = 422;
      body = { error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos', details: zodDetails(err) } };
    } else if (hasZodFastifySchemaValidationErrors(err)) {
      status = 422;
      body = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dados invalidos',
          details: err.validation.map((v) => ({ path: v.instancePath.replace(/^\//, '').replace(/\//g, '.'), message: v.message })),
        },
      };
    } else {
      const e = err as FastifyError;
      if (e.statusCode === 429) {
        status = 429;
        body = { error: { code: 'RATE_LIMITED', message: 'Muitas requisicoes. Tente novamente em instantes.' } };
      } else if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
        status = e.statusCode;
        body = { error: { code: e.code === 'FST_ERR_CTP_INVALID_JSON_BODY' ? 'BAD_REQUEST' : 'BAD_REQUEST', message: 'Requisicao invalida' } };
      }
    }

    if (status >= 500) req.log.error({ err }, 'unhandled error');
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Rota nao encontrada' } }),
  );
}
