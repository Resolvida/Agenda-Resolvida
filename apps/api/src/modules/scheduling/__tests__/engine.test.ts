import { describe, expect, it } from 'vitest';
import { canTransition, gridSlots, resolveSlot, zonedToUtc, localParts, type Busy, type DayRules } from '../engine.js';

const rules: DayRules = {
  bookingMode: 'time', openTime: '09:00', closeTime: '12:00', lunchStart: '10:30', lunchEnd: '11:00',
  slotIntervalMinutes: 30, openWeekdays: [1, 2, 3, 4, 5],
};
const T = (h: number, m = 0) => Date.UTC(2030, 0, 7, h, m);
const busy = (o: Partial<Busy> & { id: string; startMs: number; endMs: number }): Busy => ({
  serviceId: 's1', professionalId: 'p1', exclusive: true, ...o,
});

describe('tz', () => {
  it('converte São Paulo <-> UTC', () => {
    expect(zonedToUtc('2030-01-07', '09:00', 'America/Sao_Paulo').toISOString()).toBe('2030-01-07T12:00:00.000Z');
    expect(localParts(new Date('2030-01-07T02:30:00Z'), 'America/Sao_Paulo')).toEqual({ date: '2030-01-06', time: '23:30' });
  });
});

describe('gridSlots', () => {
  it('respeita almoço e fechamento', () => {
    // 2030-01-07 é segunda
    expect(gridSlots('2030-01-07', rules, 30)).toEqual(['09:00', '09:30', '10:00', '11:00', '11:30']);
    expect(gridSlots('2030-01-07', rules, 60)).toEqual(['09:00', '09:30', '11:00']);
    expect(gridSlots('2030-01-06', rules, 30)).toEqual([]); // domingo
    expect(gridSlots('2030-01-07', rules, 30, new Set(['2030-01-07']))).toEqual([]);
  });
});

describe('resolveSlot', () => {
  const base = { startMs: T(9), endMs: T(10), service: { id: 's1', capacity: 1 } };
  const pros = [{ id: 'p1' }, { id: 'p2' }];
  it('profissional escolhido', () => {
    const b = [busy({ id: 'a', startMs: T(9, 30), endMs: T(10, 30) })];
    expect(resolveSlot({ ...base, busy: b, professionalId: 'p1', activePros: pros }).ok).toBe(false);
    expect(resolveSlot({ ...base, busy: b, professionalId: 'p2', activePros: pros }).ok).toBe(true);
  });
  it('qualquer profissional escolhe o primeiro livre; ignora inativo', () => {
    const b = [busy({ id: 'a', startMs: T(9), endMs: T(10) })];
    expect(resolveSlot({ ...base, busy: b, professionalId: null, activePros: pros })).toEqual({ ok: true, professionalId: 'p2' });
    // p3 inativo ocupado não conta; p1 ocupado, só p1 ativo => conflito
    const b2 = [busy({ id: 'a', startMs: T(9), endMs: T(10) }), busy({ id: 'c', professionalId: 'p3', startMs: T(9), endMs: T(10) })];
    expect(resolveSlot({ ...base, busy: b2, professionalId: null, activePros: [{ id: 'p1' }] }).ok).toBe(false);
    expect(resolveSlot({ ...base, busy: b2, professionalId: null, activePros: [{ id: 'p1' }, { id: 'p2' }] }).ok).toBe(true);
  });
  it('intervalos adjacentes não conflitam', () => {
    const b = [busy({ id: 'a', startMs: T(10), endMs: T(11) })];
    expect(resolveSlot({ ...base, busy: b, professionalId: 'p1', activePros: pros }).ok).toBe(true);
  });
  it('exclui o próprio agendamento (reagendar)', () => {
    const b = [busy({ id: 'a', startMs: T(9), endMs: T(10) })];
    expect(resolveSlot({ ...base, busy: b, excludeId: 'a', professionalId: 'p1', activePros: pros }).ok).toBe(true);
  });
  it('sem profissionais: conflito global', () => {
    const b = [busy({ id: 'a', professionalId: null, startMs: T(9), endMs: T(10) })];
    expect(resolveSlot({ ...base, busy: b, professionalId: null, activePros: [] }).ok).toBe(false);
    expect(resolveSlot({ ...base, busy: [], professionalId: null, activePros: [] }).ok).toBe(true);
  });
  it('turma: capacidade e bloqueio de outros', () => {
    const svc = { id: 'cls', capacity: 2 };
    const cls = (id: string) => busy({ id, serviceId: 'cls', exclusive: false, startMs: T(9), endMs: T(10) });
    const i = { ...base, service: svc, professionalId: null, activePros: pros };
    expect(resolveSlot({ ...i, busy: [cls('a')] }).ok).toBe(true);
    expect(resolveSlot({ ...i, busy: [cls('a'), cls('b')] }).ok).toBe(false);
    // outro serviço sobreposto bloqueia a turma
    expect(resolveSlot({ ...i, busy: [busy({ id: 'x', startMs: T(9, 30), endMs: T(10, 30) })] }).ok).toBe(false);
    // turma sobreposta bloqueia individual
    expect(resolveSlot({ ...base, busy: [cls('a')], professionalId: 'p1', activePros: pros }).ok).toBe(false);
  });
});

describe('status', () => {
  it('transições', () => {
    expect(canTransition('active', 'completed')).toBe(true);
    expect(canTransition('cancelled', 'active')).toBe(true);
    expect(canTransition('completed', 'cancelled')).toBe(false);
  });
});
