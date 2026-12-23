import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setAccessToken } from '@/shared/lib/http';
import { authApi, bootstrapSession } from '../api/authApi';
import type { Me, RegisterInput } from '../api/types';

export const ME_KEY = ['auth', 'me'] as const;

/** Só aceita caminhos internos, evitando open redirect via ?next=//evil.com. */
export const safeRedirectPath = (value: string | null | undefined, fallback = '/admin'): string => {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
};

export function useAuth() {
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ME_KEY,
    queryFn: bootstrapSession,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const me: Me | null = meQuery.data ?? null;

  /** Guarda o token em memória e carrega /me para a nova sessão. */
  const startSession = useCallback(async (accessToken: string) => {
    setAccessToken(accessToken);
    const loaded = await authApi.me();
    queryClient.setQueryData(ME_KEY, loaded);
    return loaded;
  }, [queryClient]);

  const login = useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const res = await authApi.login(input.email, input.password);
      return startSession(res.accessToken);
    },
  });

  const register = useMutation({ mutationFn: (input: RegisterInput) => authApi.register(input) });

  const verifyEmail = useMutation({
    mutationFn: async (token: string) => {
      const res = await authApi.verifyEmail(token);
      return startSession(res.accessToken);
    },
  });

  const logout = useMutation({
    mutationFn: async () => {
      try {
        await authApi.logout();
      } finally {
        setAccessToken(null);
        queryClient.clear();
        queryClient.setQueryData(ME_KEY, null);
      }
    },
  });

  return {
    me,
    user: me?.user ?? null,
    isLoading: meQuery.isPending,
    isAuthenticated: me !== null,
    isMaster: me?.isMaster ?? false,
    ownedTenantIds: me?.memberships.map((m) => m.tenantId) ?? [],
    isOwnerOf: (tenantId: string) => me?.memberships.some((m) => m.tenantId === tenantId) ?? false,
    login,
    register,
    verifyEmail,
    logout,
    resendVerification: useMutation({ mutationFn: (email: string) => authApi.resendVerification(email) }),
    forgotPassword: useMutation({ mutationFn: (email: string) => authApi.forgotPassword(email) }),
    resetPassword: useMutation({ mutationFn: (v: { token: string; password: string }) => authApi.resetPassword(v.token, v.password) }),
    /** Recarrega /me (ex.: após criar um negócio). */
    refreshMe: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  };
}
