import type { TenantSubscription } from '../db/schema.js';

type Sub = Pick<TenantSubscription, 'status' | 'trialEndsAt' | 'currentPeriodEnd'>;

/**
 * Regra unica de "assinatura vigente" (ponytail: sem cache, 1 query por request guardado).
 * trial: ate trial_ends_at; active: sempre; canceled: ate current_period_end; demais: bloqueado.
 */
export function subscriptionAllows(sub: Sub | null | undefined, now = new Date()): boolean {
  if (!sub) return false;
  switch (sub.status) {
    case 'trial':
      return sub.trialEndsAt > now;
    case 'active':
      return true;
    case 'canceled':
      return !!sub.currentPeriodEnd && sub.currentPeriodEnd > now;
    default:
      return false;
  }
}
