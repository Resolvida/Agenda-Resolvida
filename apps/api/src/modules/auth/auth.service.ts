import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { withTransaction } from '../../db/client.js';
import type { User } from '../../db/schema.js';
import { AppError, forbidden, unauthorized } from '../../shared/errors.js';
import { ttlSeconds, signAccessToken } from '../../shared/jwt.js';
import { getMailer } from '../../shared/mail/mailer.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../../shared/security/password.js';
import { hashToken, newToken } from '../../shared/security/tokens.js';
import { authRepository as repo } from './auth.repository.js';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const VERIFY_TTL_MS = 24 * 3600_000;
const RESET_TTL_MS = 3600_000;

export type ClientInfo = { ip?: string | null; userAgent?: string | null };

export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.fullName,
  avatarUrl: u.avatarUrl,
  emailVerified: !!u.emailVerifiedAt,
  provider: 'password' as const,
  createdAt: u.createdAt,
});

async function sendLink(user: Pick<User, 'id' | 'email' | 'fullName'>, purpose: 'verify_email' | 'reset_password') {
  const token = newToken();
  const ttl = purpose === 'verify_email' ? VERIFY_TTL_MS : RESET_TTL_MS;
  await repo.invalidateOneTimeTokens(user.id, purpose);
  await repo.insertOneTimeToken({ userId: user.id, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttl) });
  const link =
    purpose === 'verify_email'
      ? `${env.WEB_ORIGIN}/auth/callback?token=${token}&type=verify`
      : `${env.WEB_ORIGIN}/login?mode=recovery&token=${token}`;
  const verify = purpose === 'verify_email';
  const subject = verify ? 'Confirme seu e-mail' : 'Redefinicao de senha';
  const text = `${verify ? 'Confirme seu e-mail' : 'Redefina sua senha'}: ${link}`;
  try {
    await getMailer().send({ to: user.email, subject, text, html: `<p>Ola${user.fullName ? `, ${user.fullName}` : ''}.</p><p><a href="${link}">${subject}</a></p>` });
  } catch (err) {
    // nunca vaza falha de envio ao cliente (evita enumeracao); fica no log
    console.error('[mail] falha ao enviar', err);
  }
}

async function issueSession(user: User, info: ClientInfo, familyId = randomUUID()) {
  const refreshToken = newToken();
  await repo.insertRefresh({
    userId: user.id,
    familyId,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400_000),
    userAgent: info.userAgent?.slice(0, 300) ?? null,
    ip: info.ip ?? null,
  });
  return { accessToken: await signAccessToken(user), expiresIn: ttlSeconds(), refreshToken };
}

export const authService = {
  async register(input: { email: string; password: string; name: string }) {
    const passwordHash = await hashPassword(input.password); // custo igual p/ e-mail novo ou existente
    const user = await repo.insertUser({ email: input.email, passwordHash, fullName: input.name });
    if (user) await sendLink(user, 'verify_email');
    return { status: 'verification_sent' as const };
  },

  async verifyEmail(token: string, info: ClientInfo) {
    const userId = await repo.consumeOneTimeToken(hashToken(token), 'verify_email');
    if (!userId) throw new AppError(400, 'INVALID_TOKEN', 'Link invalido ou expirado');
    const user = await repo.updateUser(userId, { emailVerifiedAt: new Date() });
    if (!user) throw new AppError(400, 'INVALID_TOKEN', 'Link invalido ou expirado');
    const s = await issueSession(user, info);
    return { ...s, user: publicUser(user) };
  },

  async resendVerification(email: string) {
    const user = await repo.findUserByEmail(email);
    if (user && !user.emailVerifiedAt) await sendLink(user, 'verify_email');
  },

  async login(input: { email: string; password: string }, info: ClientInfo) {
    const user = await repo.findUserByEmail(input.email);
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Muitas tentativas. Tente novamente em alguns minutos.');
    }
    const ok = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, input.password);
    if (!user || !ok) {
      if (user) await repo.registerFailedLogin(user.id, LOCK_MINUTES, MAX_FAILS);
      throw unauthorized('E-mail ou senha invalidos', 'INVALID_CREDENTIALS');
    }
    if (!user.emailVerifiedAt) throw forbidden('Confirme seu e-mail para entrar', 'EMAIL_NOT_VERIFIED');
    const fresh = (await repo.updateUser(user.id, { failedLoginCount: 0, lockedUntil: null, lastSignInAt: new Date() })) ?? user;
    const s = await issueSession(fresh, info);
    return { ...s, user: publicUser(fresh) };
  },

  /** Rotaciona o refresh. Reuso de token revogado revoga a familia inteira. */
  async refresh(rawToken: string | undefined, info: ClientInfo) {
    if (!rawToken) throw unauthorized('Sessao ausente', 'NO_REFRESH_TOKEN');
    const old = await repo.findRefresh(hashToken(rawToken));
    if (!old) throw unauthorized('Sessao invalida', 'INVALID_REFRESH_TOKEN');
    if (old.revokedAt) {
      await repo.revokeFamily(old.familyId);
      throw unauthorized('Sessao invalida', 'REFRESH_REUSED');
    }
    if (old.expiresAt <= new Date()) throw unauthorized('Sessao expirada', 'INVALID_REFRESH_TOKEN');
    const user = await repo.findUserById(old.userId);
    if (!user || !user.emailVerifiedAt) throw unauthorized('Sessao invalida', 'INVALID_REFRESH_TOKEN');

    const refreshToken = newToken();
    const newId = randomUUID();
    const won = await withTransaction(async (tx) => {
      await repo.insertRefresh(
        {
          id: newId,
          userId: user.id,
          familyId: old.familyId,
          tokenHash: hashToken(refreshToken),
          expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400_000),
          userAgent: info.userAgent?.slice(0, 300) ?? null,
          ip: info.ip ?? null,
        },
        tx,
      );
      return repo.revokeRefreshIfActive(old.id, newId, tx);
    });
    if (!won) {
      // corrida: outro request ja rotacionou este token => tratar como reuso
      await repo.revokeFamily(old.familyId);
      throw unauthorized('Sessao invalida', 'REFRESH_REUSED');
    }
    return { accessToken: await signAccessToken(user), expiresIn: ttlSeconds(), refreshToken };
  },

  async logout(rawToken: string | undefined) {
    if (!rawToken) return;
    const t = await repo.findRefresh(hashToken(rawToken));
    if (t) await repo.revokeFamily(t.familyId);
  },

  async forgotPassword(email: string) {
    const user = await repo.findUserByEmail(email);
    if (user) await sendLink(user, 'reset_password');
  },

  async resetPassword(token: string, newPassword: string) {
    const passwordHash = await hashPassword(newPassword);
    await withTransaction(async (tx) => {
      const userId = await repo.consumeOneTimeToken(hashToken(token), 'reset_password', tx);
      if (!userId) throw new AppError(400, 'INVALID_TOKEN', 'Link invalido ou expirado');
      // reset prova posse do e-mail
      const u = await repo.findUserById(userId, tx);
      await repo.updateUser(userId, { passwordHash, failedLoginCount: 0, lockedUntil: null, emailVerifiedAt: u?.emailVerifiedAt ?? new Date() }, tx);
      await repo.revokeAllForUser(userId, tx);
    });
  },

  async changePassword(userId: string, current: string, next: string) {
    const user = await repo.findUserById(userId);
    if (!user || !(await verifyPassword(user.passwordHash, current))) {
      throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Senha atual incorreta');
    }
    const passwordHash = await hashPassword(next);
    await withTransaction(async (tx) => {
      await repo.updateUser(userId, { passwordHash }, tx);
      await repo.revokeAllForUser(userId, tx);
    });
  },

  async me(userId: string) {
    const user = await repo.findUserById(userId);
    if (!user) throw unauthorized();
    return { user: publicUser(user), isMaster: user.platformRole === 'master', memberships: await repo.membershipsOf(userId) };
  },

  async updateMe(userId: string, patch: { fullName?: string; avatarUrl?: string | null }) {
    const user = await repo.updateUser(userId, {
      ...(patch.fullName !== undefined && { fullName: patch.fullName }),
      ...(patch.avatarUrl !== undefined && { avatarUrl: patch.avatarUrl }),
    });
    if (!user) throw unauthorized();
    return publicUser(user);
  },
};
