import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve ser YYYY-MM-DD');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora deve ser HH:MM');
export const status = z.enum(['active', 'completed', 'cancelled', 'no_show']);
export const phone = z.string().transform((v) => v.replace(/\D/g, '')).pipe(z.string().regex(/^\d{10,15}$/, 'Telefone inválido'));

export const tenantParams = z.object({ tenantId: z.string().uuid() });
export const apptParams = z.object({ tenantId: z.string().uuid(), appointmentId: z.string().uuid() });

export const listQuery = z.object({
  from: date.optional(), to: date.optional(), status: status.optional(), professionalId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const summaryQuery = z.object({ from: date.optional(), to: date.optional() });

export const createBody = z.object({
  serviceId: z.string().uuid(), professionalId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100), phone, date, time: time.optional(),
});
export const patchBody = z.object({
  status: status.optional(), date: date.optional(), time: time.optional(), professionalId: z.string().uuid().optional(),
}).refine((b) => Object.keys(b).length > 0, 'Informe ao menos um campo');
