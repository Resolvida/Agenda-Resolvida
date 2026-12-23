import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/lib/http';
import { BILLING_PLANS, type BillingPlanInfo } from '../api/billing';

/** Planos vindos da API (fonte única de preços), com a lista estática como placeholder. */
export function useBillingPlans() {
  return useQuery({
    queryKey: ['billing', 'plans'],
    queryFn: async () =>
      (await http.get<{ data: Array<Omit<BillingPlanInfo, 'description'>> }>('/billing/plans')).data.map((plan) => ({
        ...plan,
        description: BILLING_PLANS.find((p) => p.id === plan.id)?.description ?? '',
      })),
    placeholderData: BILLING_PLANS,
    staleTime: 5 * 60_000,
  });
}
