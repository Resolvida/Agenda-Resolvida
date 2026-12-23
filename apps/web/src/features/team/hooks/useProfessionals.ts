import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { professionalsApi, type NewProfessional } from '../api/professionalsApi';

export const professionalKeys = { list: (tenantId: string) => ['tenants', tenantId, 'professionals'] as const };

export function useProfessionals(tenantId: string | undefined) {
  return useQuery({
    queryKey: professionalKeys.list(tenantId ?? ''),
    queryFn: () => professionalsApi.list(tenantId as string),
    enabled: Boolean(tenantId),
  });
}

export function useProfessionalMutations(tenantId: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: professionalKeys.list(tenantId) });
  return {
    create: useMutation({ mutationFn: (input: NewProfessional) => professionalsApi.create(tenantId, input), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: (id: string) => professionalsApi.remove(tenantId, id), onSuccess: invalidate }),
  };
}
