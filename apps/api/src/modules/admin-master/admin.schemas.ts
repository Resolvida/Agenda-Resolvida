import { z } from 'zod';
import { pageQuery } from '../../shared/pagination.js';

export const accountsQuery = pageQuery.extend({
  status: z.enum(['trial', 'active', 'past_due', 'canceled', 'expired']).optional(),
});
export const subscriptionBody = z
  .object({
    plan: z.enum(['basic', 'pro', 'enterprise']),
    status: z.enum(['trial', 'active', 'past_due', 'canceled', 'expired']),
    trialEndsAt: z.coerce.date().optional(),
    currentPeriodEnd: z.coerce.date().nullable().optional(),
  })
  .strict();
export const ownerBody = z.object({ email: z.string().trim().toLowerCase().email() }).strict();
export const masterBody = z.object({ enabled: z.boolean() }).strict();
export const tenantIdParams = z.object({ tenantId: z.string().uuid() });
export const userIdParams = z.object({ userId: z.string().uuid() });
