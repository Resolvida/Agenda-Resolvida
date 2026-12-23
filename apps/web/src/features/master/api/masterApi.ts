import { http } from '@/shared/lib/http';
import type { MasterAccountRow, MasterUserRow, PlanId, SubscriptionStatus } from '@/shared/types/domain';

// ponytail: carrega até 100 por lista (máximo da API) e filtra no cliente; paginação real quando passar disso.
const PAGE = { page: 1, pageSize: 100 };

export const masterApi = {
  accounts: async () => (await http.get<{ data: MasterAccountRow[] }>('/master/accounts', PAGE)).data,
  users: async () => (await http.get<{ data: MasterUserRow[] }>('/master/users', PAGE)).data,
  setSubscription: (tenantId: string, body: { plan: PlanId; status: SubscriptionStatus; trialEndsAt?: string }) =>
    http.patch<void>(`/master/tenants/${tenantId}/subscription`, body),
  setOwner: (tenantId: string, email: string) => http.put<void>(`/master/tenants/${tenantId}/owner`, { email }),
  deleteTenant: (tenantId: string) => http.delete<void>(`/master/tenants/${tenantId}`),
  setMaster: (userId: string, enabled: boolean) => http.put<void>(`/master/users/${userId}/master`, { enabled }),
  deleteUser: (userId: string) => http.delete<{ deletedTenants: number }>(`/master/users/${userId}`),
};
