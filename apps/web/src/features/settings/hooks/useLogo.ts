import { useMutation, useQueryClient } from '@tanstack/react-query';
import { logoApi } from '../api/logo';

export function useLogoMutations(tenantId: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['tenants'] });
  return {
    upload: useMutation({ mutationFn: (file: File) => logoApi.upload(tenantId, file), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: () => logoApi.remove(tenantId), onSuccess: invalidate }),
  };
}
