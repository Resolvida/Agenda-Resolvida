import { http } from '@/shared/lib/http';
import type { Professional } from '@/shared/types/domain';

export type NewProfessional = { name: string; roleTitle: string; phone?: string; active?: boolean };

export const professionalsApi = {
  list: async (tenantId: string) =>
    (await http.get<{ data: Professional[] }>(`/tenants/${tenantId}/professionals`)).data,
  create: (tenantId: string, input: NewProfessional) =>
    http.post<Professional>(`/tenants/${tenantId}/professionals`, input),
  remove: (tenantId: string, proId: string) => http.delete<void>(`/tenants/${tenantId}/professionals/${proId}`),
};
