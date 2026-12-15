export const DEMO_TENANT_ID_PREFIX = 'tenant-';

export const isDemoTenantId = (id: string): boolean => id.startsWith(DEMO_TENANT_ID_PREFIX);

export const isDemoTenant = (tenant: { id: string }): boolean => isDemoTenantId(tenant.id);
