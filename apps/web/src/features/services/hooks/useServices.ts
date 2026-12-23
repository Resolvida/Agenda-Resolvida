import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { servicesApi, type NewService } from '../api/servicesApi';

export const serviceKeys = { list: (tenantId: string) => ['tenants', tenantId, 'services'] as const };

export function useServices(tenantId: string | undefined) {
  return useQuery({
    queryKey: serviceKeys.list(tenantId ?? ''),
    queryFn: () => servicesApi.list(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

export function useServiceMutations(tenantId: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: serviceKeys.list(tenantId) });
  return {
    create: useMutation({ mutationFn: (input: NewService) => servicesApi.create(tenantId, input), onSuccess: invalidate }),
    update: useMutation({
      mutationFn: (v: { id: string; patch: Partial<NewService> }) => servicesApi.update(tenantId, v.id, v.patch),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: (id: string) => servicesApi.remove(tenantId, id), onSuccess: invalidate }),
  };
}
