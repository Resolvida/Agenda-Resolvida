import { http } from '@/shared/lib/http';
import type { Service } from '@/shared/types/domain';

export type NewService = Pick<Service, 'name' | 'durationMinutes' | 'price' | 'capacity' | 'active'> & {
  description?: string;
};

export const servicesApi = {
  list: async (tenantId: string) => (await http.get<{ data: Service[] }>(`/tenants/${tenantId}/services`)).data,
  create: (tenantId: string, input: NewService) => http.post<Service>(`/tenants/${tenantId}/services`, input),
  update: (tenantId: string, serviceId: string, patch: Partial<NewService>) =>
    http.patch<Service>(`/tenants/${tenantId}/services/${serviceId}`, patch),
  remove: (tenantId: string, serviceId: string) => http.delete<void>(`/tenants/${tenantId}/services/${serviceId}`),
};
