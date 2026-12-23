import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlanId, SubscriptionStatus } from '@/shared/types/domain';
import { masterApi } from '../api/masterApi';

const KEY = ['master'] as const;

export const useMasterAccounts = () => useQuery({ queryKey: [...KEY, 'accounts'], queryFn: masterApi.accounts });
export const useMasterUsers = () => useQuery({ queryKey: [...KEY, 'users'], queryFn: masterApi.users });

export function useMasterMutations() {
  const qc = useQueryClient();
  // contas/usuários mudam juntos; tenants do próprio master também (lista "mine").
  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: KEY }), qc.invalidateQueries({ queryKey: ['tenants'] })]);
  };
  return {
    setSubscription: useMutation({ mutationFn: (v: { tenantId: string; plan: PlanId; status: SubscriptionStatus; trialEndsAt?: string }) =>
        masterApi.setSubscription(v.tenantId, { plan: v.plan, status: v.status, trialEndsAt: v.trialEndsAt }), onSuccess: refresh }),
    setOwner: useMutation({ mutationFn: (v: { tenantId: string; email: string }) => masterApi.setOwner(v.tenantId, v.email), onSuccess: refresh }),
    deleteTenant: useMutation({ mutationFn: (tenantId: string) => masterApi.deleteTenant(tenantId), onSuccess: refresh }),
    setMaster: useMutation({ mutationFn: (v: { userId: string; enabled: boolean }) => masterApi.setMaster(v.userId, v.enabled), onSuccess: refresh }),
    deleteUser: useMutation({ mutationFn: (userId: string) => masterApi.deleteUser(userId), onSuccess: refresh }),
  };
}
