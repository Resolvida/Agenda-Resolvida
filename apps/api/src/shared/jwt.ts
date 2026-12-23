import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

/** "15m" | "1h" | "30s" -> segundos. */
export function ttlSeconds(ttl = env.ACCESS_TOKEN_TTL): number {
  const m = /^(\d+)\s*([smhd])?$/.exec(ttl);
  if (!m) return 900;
  return Number(m[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 }[m[2] ?? 's'] as number);
}

export const signAccessToken = (user: { id: string; email: string }) =>
  new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds()}s`)
    .sign(key);

export async function verifyAccessToken(token: string): Promise<{ id: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    if (!payload.sub || typeof payload.email !== 'string') return null;
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}
