// Lógica pura de agenda (sem banco): fuso, grade de slots, conflito de intervalo.
// Porta de tenant_slot_conflict / get_tenant_occupied_slots, sem os bugs do legado.

const pad = (n: number) => String(n).padStart(2, '0');

export const hhmm = (t: string): string => t.slice(0, 5);
export const toMin = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const fromMin = (m: number): string => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const isDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const isTime = (s: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Offset (ms) do fuso `tz` no instante `utcMs`. */
function tzOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(utcMs / 1000) * 1000;
}

/** "YYYY-MM-DD" + "HH:MM" locais no fuso => instante UTC. */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const naive = Date.UTC(y!, mo! - 1, d!, h, mi);
  let ms = naive - tzOffsetMs(naive, tz);
  ms = naive - tzOffsetMs(ms, tz); // 2ª passada cobre transição de DST
  return new Date(ms);
}

export function localParts(d: Date, tz: string): { date: string; time: string } {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` };
}

export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export interface DayRules {
  bookingMode: 'time' | 'day';
  openTime: string | null;
  closeTime: string | null;
  lunchStart: string | null;
  lunchEnd: string | null;
  slotIntervalMinutes: number;
  openWeekdays: number[];
}

/** Início do dia local, fim do dia local (instantes). */
export const dayBounds = (date: string, tz: string) => ({
  from: zonedToUtc(date, '00:00', tz),
  to: zonedToUtc(addDays(date, 1), '00:00', tz),
});

/** O intervalo [time, time+duração) cabe no expediente e não toca o almoço? */
export function fitsHours(time: string, durationMin: number, r: DayRules): boolean {
  if (!r.openTime || !r.closeTime) return false;
  const s = toMin(time), e = s + durationMin;
  if (s < toMin(r.openTime) || e > toMin(r.closeTime)) return false;
  if (r.lunchStart && r.lunchEnd && s < toMin(r.lunchEnd) && e > toMin(r.lunchStart)) return false;
  return true;
}

/** Grade candidata do dia (sem considerar conflitos / passado). */
export function gridSlots(date: string, r: DayRules, durationMin: number, closures: ReadonlySet<string> = new Set()): string[] {
  if (r.bookingMode !== 'time' || !r.openTime || !r.closeTime) return [];
  if (!r.openWeekdays.includes(weekday(date)) || closures.has(date)) return [];
  const step = Math.max(5, r.slotIntervalMinutes);
  const out: string[] = [];
  for (let m = toMin(r.openTime); m + durationMin <= toMin(r.closeTime); m += step) {
    const t = fromMin(m);
    if (fitsHours(t, durationMin, r)) out.push(t);
  }
  return out;
}

export interface Busy {
  id: string;
  serviceId: string;
  professionalId: string | null;
  startMs: number;
  endMs: number;
  /** false = turma (não exclusivo) */
  exclusive: boolean;
}

export interface ConflictInput {
  startMs: number;
  endMs: number;
  service: { id: string; capacity: number };
  busy: readonly Busy[];
  excludeId?: string;
}

const overlaps = (b: Busy, s: number, e: number) => s < b.endMs && b.startMs < e;

/** Turma (capacity>1): mesma turma no mesmo início até a capacidade; qualquer outro sobreposto bloqueia. */
export function classConflict({ startMs, endMs, service, busy, excludeId }: ConflictInput): boolean {
  const over = busy.filter((b) => b.id !== excludeId && overlaps(b, startMs, endMs));
  const same = over.filter((b) => b.serviceId === service.id && b.startMs === startMs);
  if (same.length >= service.capacity) return true;
  return over.some((b) => !(b.serviceId === service.id && b.startMs === startMs));
}

/** Individual para um profissional (null = tenant sem profissionais). */
export function individualConflict(i: ConflictInput & { professionalId: string | null }): boolean {
  const over = i.busy.filter((b) => b.id !== i.excludeId && overlaps(b, i.startMs, i.endMs));
  // turma sobreposta ocupa o recurso para todos (simétrico ao conflito de turma)
  if (over.some((b) => !b.exclusive)) return true;
  if (i.professionalId === null) return over.length > 0;
  return over.some((b) => b.professionalId === i.professionalId);
}

export type Pick = { ok: true; professionalId: string | null } | { ok: false };

/**
 * Resolve profissional e conflito (4 ramos). `activePros` já filtrados por ativos e ordenados por nome;
 * profissionais inativos nunca contam.
 */
export function resolveSlot(
  i: ConflictInput & { professionalId: string | null; activePros: readonly { id: string }[] },
): Pick {
  if (i.service.capacity > 1) return classConflict(i) ? { ok: false } : { ok: true, professionalId: null };
  if (i.professionalId) {
    return individualConflict(i) ? { ok: false } : { ok: true, professionalId: i.professionalId };
  }
  if (i.activePros.length > 0) {
    const free = i.activePros.find((p) => !individualConflict({ ...i, professionalId: p.id }));
    return free ? { ok: true, professionalId: free.id } : { ok: false };
  }
  return individualConflict({ ...i, professionalId: null }) ? { ok: false } : { ok: true, professionalId: null };
}

/** Modo dia: vagas restantes do serviço no dia. */
export const dayRemaining = (capacity: number, activeCount: number): number => Math.max(0, capacity - activeCount);

/** Máquina de estados do dono. */
export type Status = 'active' | 'completed' | 'cancelled' | 'no_show';
const NEXT: Record<Status, Status[]> = {
  active: ['completed', 'cancelled', 'no_show'],
  completed: ['active'],
  cancelled: ['active'],
  no_show: ['active'],
};
export const canTransition = (from: Status, to: Status): boolean => from === to || NEXT[from].includes(to);
