import { z } from 'zod';

export const serviceBody = z
  .object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).nullable().optional(),
    durationMinutes: z.number().int().min(5).max(720),
    price: z.number().min(0).max(100000),
    capacity: z.number().int().min(1).max(500).default(1),
    active: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(100000).default(0),
  })
  .strict();
export const servicePatch = serviceBody.partial().strict();

export const professionalBody = z
  .object({
    name: z.string().trim().min(1).max(100),
    roleTitle: z.string().trim().min(1).max(100).default('Profissional'),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{10,15}$/, 'Telefone invalido'))
      .nullable()
      .optional(),
    active: z.boolean().default(true),
  })
  .strict();
export const professionalPatch = professionalBody.partial().strict();

export const serviceParams = z.object({ tenantId: z.string(), serviceId: z.string().uuid() });
export const professionalParams = z.object({ tenantId: z.string(), professionalId: z.string().uuid() });
