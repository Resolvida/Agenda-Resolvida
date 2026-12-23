import type { BusinessSettings } from '@/shared/types/domain';

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
const toTime = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export const generateSlots = (s: BusinessSettings, date: Date, serviceMinutes: number): string[] => {
  if (!s.openWeekdays.includes(date.getDay()) || !s.openTime || !s.closeTime) return [];
  const open = toMin(s.openTime);
  const close = toMin(s.closeTime);
  const step = Math.max(5, s.slotIntervalMinutes);
  const dur = Math.max(5, serviceMinutes);
  const ls = s.lunchStart ? toMin(s.lunchStart) : null;
  const le = s.lunchEnd ? toMin(s.lunchEnd) : null;
  const out: string[] = [];
  for (let t = open; t + dur <= close; t += step) {
    if (ls !== null && le !== null && t < le && t + dur > ls) continue;
    out.push(toTime(t));
  }
  return out;
};

const slotDate = (date: string, time: string) => new Date(`${date}T${time}:00`);

/** True when the slot already started. */
export const isPastSlot = (date: string, time: string, now: Date) => slotDate(date, time) <= now;
