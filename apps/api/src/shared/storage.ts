import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { env } from '../config/env.js';

/** Interface p/ trocar disco local por S3/R2 depois. `key` e relativa (ex.: tenants/<id>/logo.png). */
export interface Storage {
  put(key: string, data: Buffer): Promise<void>;
  remove(key: string): Promise<void>;
  /** URL publica relativa servida pela API. */
  urlFor(key: string): string;
}

export const uploadRoot = () => resolve(env.UPLOAD_DIR);

function safePath(key: string) {
  const root = uploadRoot();
  const p = resolve(join(root, key));
  if (!p.startsWith(root + sep)) throw new Error('invalid storage key');
  return p;
}

export const localStorage: Storage = {
  async put(key, data) {
    const p = safePath(key);
    await mkdir(resolve(p, '..'), { recursive: true });
    await writeFile(p, data);
  },
  async remove(key) {
    await unlink(safePath(key)).catch(() => undefined);
  },
  urlFor: (key) => `/uploads/${key}`,
};
