import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email().max(254);
export const password = z.string().min(8, 'Minimo de 8 caracteres').max(128);

export const registerBody = z.object({ email, password, name: z.string().trim().min(2).max(100) });
export const tokenBody = z.object({ token: z.string().min(10).max(200) });
export const emailBody = z.object({ email });
export const loginBody = z.object({ email, password: z.string().min(1).max(128) });
export const resetBody = z.object({ token: z.string().min(10).max(200), password });
export const changePasswordBody = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
export const patchMeBody = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    avatarUrl: z.string().url().max(500).nullable().optional(),
  })
  .strict();
