import { http } from '@/shared/lib/http';
import type { BusinessSettings, SegmentType, SiteStyle, Tenant } from '@/shared/types/domain';

export interface CreateTenantInput {
  name: string;
  slug: string;
  segment: SegmentType;
  phone: string;
  primaryColor: string;
  siteStyle: SiteStyle;
  bookingMode: BusinessSettings['bookingMode'];
  openTime: string;
  closeTime: string;
  openWeekdays: number[];
  firstService: { name: string; price: number; durationMinutes: number; capacity: number };
}

export type TenantPatch = Partial<
  Pick<Tenant, 'name' | 'phone' | 'email' | 'primaryColor' | 'siteStyle' | 'bio' | 'address'>
>;

/** Resposta da API: `billing` aninhado; o front trabalha com o Tenant achatado. */
interface BillingDto {
  plan: Tenant['plan'];
  status: Tenant['subscriptionStatus'];
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  method: Tenant['billingMethod'];
  accessAllowed: boolean;
}
type TenantDto = Omit<Tenant, 'plan' | 'subscriptionStatus' | 'trialEndsAt' | 'currentPeriodEnd' | 'billingMethod' | 'accessAllowed'> & {
  billing?: BillingDto | null;
};

export const toTenant = (dto: TenantDto): Tenant => {
  const { billing, ...rest } = dto;
  return {
    ...rest,
    plan: billing?.plan ?? 'basic',
    subscriptionStatus: billing?.status ?? 'expired',
    trialEndsAt: billing?.trialEndsAt ?? null,
    currentPeriodEnd: billing?.currentPeriodEnd ?? null,
    billingMethod: billing?.method ?? null,
    accessAllowed: billing ? billing.accessAllowed : false,
  };
};

export const tenantsApi = {
  listMine: async () => (await http.get<{ data: TenantDto[] }>('/tenants/mine')).data.map(toTenant),
  get: async (tenantId: string) => toTenant(await http.get<TenantDto>(`/tenants/${tenantId}`)),
  create: (input: CreateTenantInput) =>
    http.post<{ id: string; slug: string }>('/tenants', { ...input, phone: input.phone.replace(/\D/g, '') }),
  update: (tenantId: string, patch: TenantPatch) => http.patch<unknown>(`/tenants/${tenantId}`, patch),
  updateSettings: (tenantId: string, settings: Partial<BusinessSettings>) =>
    http.patch<BusinessSettings>(`/tenants/${tenantId}/settings`, settings),
  slugAvailable: (slug: string) =>
    http.get<{ available: boolean }>('/tenants/slug-available', { slug }).then((r) => r.available),
};
