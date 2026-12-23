import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/** HMAC-SHA256 do corpo BRUTO; aceita assinatura em base64 ou hex; comparacao em tempo constante. */
export function verifySignature(raw: Buffer, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const mac = createHmac('sha256', secret).update(raw).digest();
  const given = header.trim();
  const candidates = [Buffer.from(given, 'base64'), Buffer.from(given, 'hex')];
  return candidates.some((c) => c.length === mac.length && timingSafeEqual(c, mac));
}

export const HANDLED = ['subscription.trial_started', 'subscription.completed', 'subscription.renewed', 'subscription.payment_failed', 'subscription.cancelled'] as const;
export type HandledEvent = (typeof HANDLED)[number];

const str = z.string().nullish();
export const eventSchema = z.object({
  id: z.string().min(1),
  event: z.string(),
  createdAt: z.union([z.string(), z.number()]).nullish(),
  data: z.object({
    subscription: z.object({
      id: str, amount: z.number().nullish(), method: str, trialEndsAt: str, currentPeriodEnd: str,
    }).partial().nullish(),
    checkout: z.object({
      id: str, externalId: str, methods: z.array(z.string()).nullish(),
      metadata: z.object({ tenantId: str, plan: str }).partial().nullish(),
    }).partial().nullish(),
    payment: z.object({ id: str, amount: z.number().nullish() }).partial().nullish(),
  }).partial().nullish(),
});
export type WebhookEvent = z.infer<typeof eventSchema>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** externalId = tenant_<uuid>_<metodo>_<yyyymmdd>; cai para metadata.tenantId. */
export function tenantIdOf(e: WebhookEvent): string | null {
  const ck = e.data?.checkout;
  const fromExternal = ck?.externalId?.split('_')[1];
  const id = fromExternal && UUID.test(fromExternal) ? fromExternal : ck?.metadata?.tenantId;
  return id && UUID.test(id) ? id.toLowerCase() : null;
}

export const toDate = (v: unknown): Date | null => {
  if (v === null || v === undefined || v === '') return null;
  const d = new Date(typeof v === 'number' ? v : String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
