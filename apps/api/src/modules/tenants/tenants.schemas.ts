import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Use HH:MM').transform((v) => v.slice(0, 5));
const weekdays = z.array(z.number().int().min(0).max(6)).min(1).max(7).transform((a) => [...new Set(a)].sort());
const phone = z.string().transform((v) => v.replace(/\D/g, '')).pipe(z.string().regex(/^\d{10,15}$/, 'Telefone invalido'));
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use letras minusculas, numeros e hifen');

export const segment = z.enum(['salon', 'barbershop', 'gym', 'clinic', 'services']);
export const siteStyle = z.enum(['clean', 'warm', 'bold']);
export const bookingMode = z.enum(['time', 'day']);

export const settingsFields = {
  bookingMode,
  openTime: hhmm.nullable(),
  closeTime: hhmm.nullable(),
  lunchStart: hhmm.nullable(),
  lunchEnd: hhmm.nullable(),
  slotIntervalMinutes: z.number().int().min(5).max(720),
  openWeekdays: weekdays,
  minNoticeMinutes: z.number().int().min(0).max(60 * 24 * 30),
  maxAdvanceDays: z.number().int().min(1).max(365),
};

export type SettingsValues = {
  bookingMode: 'time' | 'day';
  openTime: string | null;
  closeTime: string | null;
  lunchStart: string | null;
  lunchEnd: string | null;
  slotIntervalMinutes: number;
  openWeekdays: number[];
  minNoticeMinutes: number;
  maxAdvanceDays: number;
};

/** Regras cruzadas (espelham os CHECKs do banco, p/ dar 422 amigavel). */
export function settingsIssues(s: SettingsValues): string | null {
  if (s.bookingMode === 'time') {
    if (!s.openTime || !s.closeTime) return 'Informe horario de abertura e fechamento';
    if (s.closeTime <= s.openTime) return 'Fechamento deve ser depois da abertura';
  }
  if ((s.lunchStart === null) !== (s.lunchEnd === null)) return 'Informe inicio e fim do almoco';
  if (s.lunchStart && s.lunchEnd) {
    if (s.lunchEnd <= s.lunchStart) return 'Fim do almoco deve ser depois do inicio';
    if (!s.openTime || !s.closeTime || s.lunchStart < s.openTime || s.lunchEnd > s.closeTime) return 'Almoco fora do expediente';
  }
  return null;
}

export const createTenantBody = z
  .object({
    name: z.string().trim().min(2).max(100),
    slug,
    segment: segment.default('salon'),
    phone,
    primaryColor: color.default('#ec4899'),
    siteStyle: siteStyle.default('warm'),
    bookingMode: bookingMode.default('time'),
    openTime: hhmm.nullable().default('09:00'),
    closeTime: hhmm.nullable().default('18:00'),
    openWeekdays: weekdays.default([1, 2, 3, 4, 5, 6]),
    lunchStart: hhmm.nullable().default(null),
    lunchEnd: hhmm.nullable().default(null),
    slotIntervalMinutes: settingsFields.slotIntervalMinutes.default(30),
    firstService: z.object({
      name: z.string().trim().min(1).max(100),
      price: z.number().min(0).max(100000),
      durationMinutes: z.number().int().min(5).max(720),
      capacity: z.number().int().min(1).max(500).default(1),
    }),
  })
  .strict();
export type CreateTenantInput = z.infer<typeof createTenantBody>;

export const patchTenantBody = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone,
    email: z.string().trim().toLowerCase().email().max(254).nullable(),
    primaryColor: color,
    siteStyle,
    bio: z.string().trim().max(1000).nullable(),
    address: z.string().trim().max(300).nullable(),
  })
  .partial()
  .strict();

export const patchSettingsBody = z.object(settingsFields).partial().strict();

export const slugQuery = z.object({ slug: z.string().trim().toLowerCase().max(60) });
export const tenantParams = z.object({ tenantId: z.string() });
