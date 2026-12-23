import argon2 from 'argon2';

const opts = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (plain: string) => argon2.hash(plain, opts);

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/** Hash valido usado p/ igualar o tempo de resposta quando o usuario nao existe. */
export const DUMMY_HASH = await hashPassword('dummy-password-for-timing');
