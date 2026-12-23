import { getAccessToken, http, refreshAccessToken, setAccessToken } from '@/shared/lib/http';
import type { LoginResponse, Me, RegisterInput } from './types';

export const authApi = {
  register: (input: RegisterInput) => http.post<{ status: string }>('/auth/register', input, { auth: false }),
  verifyEmail: (token: string) => http.post<LoginResponse>('/auth/verify-email', { token }, { auth: false }),
  resendVerification: (email: string) => http.post<void>('/auth/resend-verification', { email }, { auth: false }),
  login: (email: string, password: string) =>
    http.post<LoginResponse>('/auth/login', { email, password }, { auth: false }),
  logout: () => http.post<void>('/auth/logout'),
  forgotPassword: (email: string) => http.post<void>('/auth/forgot-password', { email }, { auth: false }),
  resetPassword: (token: string, password: string) =>
    http.post<void>('/auth/reset-password', { token, password }, { auth: false }),
  me: () => http.get<Me>('/me'),
};

/** Sessão no boot: troca o cookie de refresh por um access token e carrega /me. */
export const bootstrapSession = async (): Promise<Me | null> => {
  if (getAccessToken()) {
    try {
      return await authApi.me();
    } catch {
      // cai para o refresh abaixo
    }
  }
  const token = await refreshAccessToken();
  if (!token) return null;
  try {
    return await authApi.me();
  } catch {
    setAccessToken(null);
    return null;
  }
};
