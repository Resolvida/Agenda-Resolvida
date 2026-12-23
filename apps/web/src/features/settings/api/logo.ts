import { http } from '@/shared/lib/http';
import { validateTenantLogo } from '@/shared/lib/logo';

export const logoApi = {
  upload: (tenantId: string, file: File) => {
    const invalid = validateTenantLogo(file);
    if (invalid) return Promise.reject(new Error(invalid));
    const form = new FormData();
    form.append('file', file);
    return http.upload<{ logoUrl: string }>(`/tenants/${tenantId}/logo`, form);
  },
  remove: (tenantId: string) => http.delete<void>(`/tenants/${tenantId}/logo`),
};
