export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  emailVerified: boolean;
  provider?: string;
  createdAt: string;
}

export interface Membership {
  tenantId: string;
  role: 'owner' | 'admin';
}

/** Resposta de GET /me. */
export interface Me {
  user: AuthUser;
  isMaster: boolean;
  memberships: Membership[];
}

export interface LoginResponse {
  accessToken: string;
  expiresIn?: number;
  user: AuthUser;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
}
