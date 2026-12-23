import { ZodError } from 'zod';

/** Erro de dominio: vira { error: { code, message, details? } } com o status HTTP informado. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', message, details);
export const validation = (message: string, details?: unknown) => new AppError(422, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Nao autenticado', code = 'UNAUTHORIZED') => new AppError(401, code, message);
export const forbidden = (message = 'Acesso negado', code = 'FORBIDDEN') => new AppError(403, code, message);
export const notFound = (message = 'Nao encontrado', code = 'NOT_FOUND') => new AppError(404, code, message);
export const conflict = (code: string, message: string, details?: unknown) => new AppError(409, code, message, details);

export function zodDetails(err: ZodError) {
  return err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}
