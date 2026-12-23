import { createHash, randomBytes } from 'node:crypto';

/** Token opaco de 256 bits (base64url). */
export const newToken = () => randomBytes(32).toString('base64url');

/** sha256 do token (o banco guarda so o hash, em bytea). */
export const hashToken = (token: string) => createHash('sha256').update(token).digest();
