import { useCallback, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BusinessSettings, Tenant } from '@/shared/types/domain';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { tenantsApi, type CreateTenantInput, type TenantPatch } from '../api/tenantsApi';

export const tenantKeys = {
  mine: ['tenants', 'mine'] as const,
  one: (id: string) => ['tenants', id] as const,
};

const STORAGE_KEY = 'agenda:current-tenant-id';
const listeners = new Set<() => void>();
const readSelected = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const selectTenantId = (id: string) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // armazenamento indisponível: seleção vale só até recarregar
  }
  listeners.forEach((cb) => cb());
};

/** Negócios do usuário logado. */
export function useMyTenants() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...tenantKeys.mine, user?.id],
    queryFn: tenantsApi.listMine,
    enabled: isAuthenticated,
  });
}

/** Negócio selecionado no painel (persistido localmente; cai no primeiro da lista). */
export function useCurrentTenant() {
  const { isMaster } = useAuth();
  const query = useMyTenants();
  const selectedId = useSyncExternalStore(subscribe, readSelected, () => null);
  const mine = query.data ?? [];
  const inMine = mine.find((t) => t.id === selectedId);
  // Master pode abrir o painel de qualquer conta (GET /tenants/:id é liberado para master).
  const extra = useTenant(!inMine && isMaster && selectedId ? selectedId : undefined);
  const tenants = extra.data ? [...mine, extra.data] : mine;
  const currentTenant: Tenant | null = inMine ?? extra.data ?? mine[0] ?? null;
  const setCurrentTenantId = useCallback((id: string) => selectTenantId(id), []);
  return {
    tenants,
    currentTenant,
    setCurrentTenantId,
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    error: query.error,
    refetch: query.refetch,
  };
}

/** Um negócio específico (usado também pelo modo demo). */
export function useTenant(tenantId: string | undefined) {
  return useQuery({
    queryKey: tenantKeys.one(tenantId ?? ''),
    queryFn: () => tenantsApi.get(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

const useInvalidateTenants = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['tenants'] });
};

export function useUpdateTenant(tenantId: string) {
  const invalidate = useInvalidateTenants();
  return useMutation({
    mutationFn: (patch: TenantPatch) => tenantsApi.update(tenantId, patch),
    onSuccess: invalidate,
  });
}

export function useUpdateSettings(tenantId: string) {
  const invalidate = useInvalidateTenants();
  return useMutation({
    mutationFn: (settings: Partial<BusinessSettings>) => tenantsApi.updateSettings(tenantId, settings),
    onSuccess: invalidate,
  });
}

export function useCreateTenant() {
  const invalidate = useInvalidateTenants();
  const { refreshMe } = useAuth();
  return useMutation({
    mutationFn: (input: CreateTenantInput) => tenantsApi.create(input),
    onSuccess: async (created) => {
      selectTenantId(created.id);
      await Promise.all([invalidate(), refreshMe()]);
    },
  });
}

/** Disponibilidade do slug (a API aplica a lista de slugs reservados). Só consulta com 3+ caracteres. */
export function useSlugAvailable(slug: string, enabled = true) {
  return useQuery({
    queryKey: ['tenants', 'slug-available', slug],
    queryFn: () => tenantsApi.slugAvailable(slug),
    enabled: enabled && slug.length >= 3,
    staleTime: 30_000,
  });
}
