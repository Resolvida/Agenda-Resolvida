import { z } from 'zod';
import { phone } from '../scheduling/scheduling.schemas.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const slugParams = z.object({ slug: z.string().min(3).max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/) });
export const availabilityQuery = z.object({ date, serviceId: z.string().uuid(), professionalId: z.string().uuid().optional() });
export const bookBody = z.object({
  serviceId: z.string().uuid(), professionalId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100), phone, date, time: time.optional(),
});
export const tokenParams = z.object({ token: z.string().min(20).max(100) });
export const rescheduleBody = z.object({ date, time: time.optional() });
