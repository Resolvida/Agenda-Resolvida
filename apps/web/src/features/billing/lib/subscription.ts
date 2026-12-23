import type { Tenant } from '@/shared/types/domain';

const DAY_MS = 24 * 60 * 60 * 1000;

/** O servidor decide (accessAllowed); sem o campo, cai na regra local só para exibição. */
export const isBlocked = (tenant: Pick<Tenant, 'subscriptionStatus' | 'trialEndsAt' | 'accessAllowed'>): boolean => {
  if (tenant.accessAllowed !== undefined) return !tenant.accessAllowed;
  return ['expired', 'past_due', 'canceled'].includes(tenant.subscriptionStatus)
    || (tenant.subscriptionStatus === 'trial' && tenant.trialEndsAt !== null && Date.parse(tenant.trialEndsAt) <= Date.now());
};

export const trialDaysRemaining = (tenant: Pick<Tenant, 'trialEndsAt'>): number =>
  tenant.trialEndsAt ? Math.max(0, Math.ceil((Date.parse(tenant.trialEndsAt) - Date.now()) / DAY_MS)) : 0;
