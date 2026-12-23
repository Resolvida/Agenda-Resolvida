import { advisoryXactLock, db, isExclusionViolation, withTransaction, type Tx } from '../../db/client.js';
import type { Professional, Service } from '../../db/schema.js';
import { AppError, conflict, notFound, validation } from '../../shared/errors.js';
import { hashToken, newToken } from '../../shared/security/tokens.js';
import {
  addDays, canTransition, dayBounds, dayRemaining, fitsHours, gridSlots, hhmm, isDate, isTime, localParts,
  resolveSlot, zonedToUtc, type DayRules, type Status,
} from './engine.js';
import { schedulingRepository as repo, type ApptRow } from './scheduling.repository.js';

type Cfg = NonNullable<Awaited<ReturnType<typeof repo.getTenantConfig>>>;
export type Actor = 'owner' | 'client';

export const slotTaken = () => conflict('SLOT_TAKEN', 'Esse horário não está mais disponível');
const invalidSlot = (msg = 'Horário inválido') => new AppError(422, 'INVALID_SLOT', msg);

export const rulesOf = (s: Cfg['settings']): DayRules => ({
  bookingMode: s.bookingMode,
  openTime: s.openTime ? hhmm(s.openTime) : null,
  closeTime: s.closeTime ? hhmm(s.closeTime) : null,
  lunchStart: s.lunchStart ? hhmm(s.lunchStart) : null,
  lunchEnd: s.lunchEnd ? hhmm(s.lunchEnd) : null,
  slotIntervalMinutes: s.slotIntervalMinutes,
  openWeekdays: s.openWeekdays,
});

export function toDto(a: ApptRow, tz: string) {
  const l = localParts(a.startsAt, tz);
  return {
    id: a.id, serviceId: a.serviceId, serviceName: a.serviceName,
    professionalId: a.professionalId, professionalName: a.professionalName,
    clientId: a.clientId, clientName: a.clientName, clientPhone: a.clientPhone,
    price: Number(a.price), durationMinutes: a.durationMinutes,
    date: l.date, time: a.allDay ? '00:00' : l.time, allDay: a.allDay,
    startsAt: a.startsAt.toISOString(), endsAt: a.endsAt.toISOString(),
    status: a.status, cancelledAt: a.cancelledAt?.toISOString() ?? null, cancelledBy: a.cancelledBy,
  };
}

export async function loadCfg(x: Parameters<typeof repo.getTenantConfig>[0], tenantId: string): Promise<Cfg> {
  const cfg = await repo.getTenantConfig(x, tenantId);
  if (!cfg) throw notFound('Negócio não encontrado', 'TENANT_NOT_FOUND');
  return cfg;
}

export interface Placement {
  startsAt: Date; endsAt: Date; allDay: boolean; exclusive: boolean; durationMinutes: number;
  professional: Pick<Professional, 'id' | 'name'>;
}

/**
 * Valida e posiciona um agendamento (data/hora/profissional) sob lock de tenant+dia.
 * Usado por criar (dono/público), mover (dono) e reagendar (cliente).
 */
export async function place(tx: Tx, i: {
  cfg: Cfg; service: Service; professionalId?: string | null; date: string; time?: string | null;
  actor: Actor; excludeId?: string; now: Date;
  /** false: profissional inativo vira "qualquer" em vez de erro (reagendar mantendo o anterior) */
  strictPro?: boolean;
}): Promise<Placement> {
  const { cfg, service, actor, now } = i;
  const tz = cfg.tenant.timezone, tenantId = cfg.tenant.id, rules = rulesOf(cfg.settings);
  if (!isDate(i.date)) throw invalidSlot('Data inválida');

  const today = localParts(now, tz).date;
  if (actor === 'client' && (i.date < today || i.date > addDays(today, cfg.settings.maxAdvanceDays))) throw invalidSlot('Data fora do período de agendamento');
  if (!rules.openWeekdays.includes(new Date(`${i.date}T00:00:00Z`).getUTCDay())) throw invalidSlot('Não há atendimento neste dia');
  if (await repo.isClosed(tx, tenantId, i.date)) throw invalidSlot('Não há atendimento nesta data');

  await advisoryXactLock(tx, `${tenantId}:${i.date}`);

  const pros = await repo.activeProfessionals(tx, tenantId);
  if (pros.length === 0) throw new AppError(422, 'NO_PROFESSIONAL', 'Cadastre ao menos um profissional ativo');
  let requested: Professional | undefined;
  if (i.professionalId) {
    requested = pros.find((p) => p.id === i.professionalId);
    if (!requested && i.strictPro !== false) throw notFound('Profissional não encontrado', 'PROFESSIONAL_NOT_FOUND');
  }

  if (rules.bookingMode === 'day') {
    const { from, to } = dayBounds(i.date, tz);
    if (dayRemaining(service.capacity, await repo.dayCount(tx, tenantId, service.id, from, to, i.excludeId)) === 0) throw slotTaken();
    const pro = requested ?? pros[0]!;
    return { startsAt: from, endsAt: to, allDay: true, exclusive: false, durationMinutes: service.durationMinutes, professional: pro };
  }

  if (!i.time || !isTime(i.time)) throw invalidSlot('Horário inválido');
  if (!fitsHours(i.time, service.durationMinutes, rules)) throw invalidSlot('Horário fora do expediente');
  const startsAt = zonedToUtc(i.date, i.time, tz);
  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
  if (actor === 'client') {
    if (startsAt.getTime() < now.getTime() + cfg.settings.minNoticeMinutes * 60_000) throw invalidSlot('Antecedência mínima não respeitada');
    if (!gridSlots(i.date, rules, service.durationMinutes).includes(i.time)) throw invalidSlot();
  }

  const busy = await repo.busy(tx, tenantId, startsAt, endsAt);
  const r = resolveSlot({
    startMs: startsAt.getTime(), endMs: endsAt.getTime(), service, busy, excludeId: i.excludeId,
    professionalId: requested?.id ?? null, activePros: pros,
  });
  if (!r.ok) throw slotTaken();
  // turma: sem profissional "dono" do horario; grava o escolhido ou o primeiro ativo (coluna NOT NULL), nao exclusivo
  const pro = pros.find((p) => p.id === r.professionalId) ?? requested ?? pros[0]!;
  return { startsAt, endsAt, allDay: false, exclusive: service.capacity === 1, durationMinutes: service.durationMinutes, professional: pro };
}

/** Mapeia a EXCLUDE do banco (rede de seguranca) para SLOT_TAKEN. */
export async function guardInsert<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isExclusionViolation(e)) throw slotTaken();
    throw e;
  }
}

/** Cria agendamento (preco/nome sempre do servidor). Chamar dentro de transacao. */
export async function book(tx: Tx, i: {
  tenantId: string; serviceId: string; professionalId?: string | null; name: string; phone: string;
  date: string; time?: string | null; actor: Actor; now: Date; withToken?: boolean; maxActivePerPhone?: number;
}) {
  const cfg = await loadCfg(tx, i.tenantId);
  const service = await repo.getService(tx, i.tenantId, i.serviceId);
  if (!service || !service.active || service.archivedAt) throw notFound('Serviço não encontrado', 'SERVICE_NOT_FOUND');

  if (i.maxActivePerPhone) {
    await advisoryXactLock(tx, `${i.tenantId}:phone:${i.phone}`);
    if ((await repo.countActiveFuture(tx, i.tenantId, i.phone, i.now)) >= i.maxActivePerPhone) {
      throw new AppError(429, 'TOO_MANY_BOOKINGS', 'Limite de agendamentos ativos para este telefone');
    }
  }

  const pl = await place(tx, { cfg, service, professionalId: i.professionalId, date: i.date, time: i.time, actor: i.actor, now: i.now });
  const client = await repo.upsertClient(tx, i.tenantId, i.name, i.phone);
  const manageToken = i.withToken ? newToken() : undefined;
  const row = await guardInsert(() =>
    repo.insert(tx, {
      tenantId: i.tenantId, serviceId: service.id, professionalId: pl.professional.id, clientId: client.id,
      serviceName: service.name, professionalName: pl.professional.name, clientName: i.name, clientPhone: i.phone,
      price: service.price, durationMinutes: pl.durationMinutes, startsAt: pl.startsAt, endsAt: pl.endsAt,
      allDay: pl.allDay, exclusive: pl.exclusive, manageTokenHash: manageToken ? hashToken(manageToken) : null,
    }),
  );
  return { row, manageToken, tz: cfg.tenant.timezone };
}

/** Reconfere conflito do horario ja gravado (reativar sem mover). Sob lock do dia. */
async function recheckStored(tx: Tx, cfg: Cfg, a: ApptRow, service: Service) {
  const tz = cfg.tenant.timezone, tenantId = cfg.tenant.id;
  await advisoryXactLock(tx, `${tenantId}:${localParts(a.startsAt, tz).date}`);
  if (a.allDay) {
    const { from, to } = dayBounds(localParts(a.startsAt, tz).date, tz);
    if (dayRemaining(service.capacity, await repo.dayCount(tx, tenantId, service.id, from, to, a.id)) === 0) throw slotTaken();
    return;
  }
  const pros = await repo.activeProfessionals(tx, tenantId);
  const busy = await repo.busy(tx, tenantId, a.startsAt, a.endsAt);
  const r = resolveSlot({
    startMs: a.startsAt.getTime(), endMs: a.endsAt.getTime(), service, busy, excludeId: a.id,
    professionalId: service.capacity > 1 ? null : a.professionalId, activePros: pros,
  });
  if (!r.ok) throw slotTaken();
}

export interface OwnerPatch { status?: Status; date?: string; time?: string; professionalId?: string }

export const schedulingService = {
  async list(tenantId: string, q: { from?: string; to?: string; status?: Status; professionalId?: string; page: number; pageSize: number }, now = new Date()) {
    const cfg = await loadCfg(db, tenantId);
    const tz = cfg.tenant.timezone;
    const from = q.from ?? localParts(now, tz).date;
    const to = q.to ?? addDays(from, 30);
    if (!isDate(from) || !isDate(to) || to < from) throw validation('Período inválido');
    if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000) throw validation('Período máximo de 366 dias');
    const { rows, total } = await repo.list(tenantId, {
      from: dayBounds(from, tz).from, to: dayBounds(to, tz).to, status: q.status, professionalId: q.professionalId,
      limit: q.pageSize, offset: (q.page - 1) * q.pageSize,
    });
    return { data: rows.map((r) => toDto(r, tz)), meta: { page: q.page, pageSize: q.pageSize, total } };
  },

  async get(tenantId: string, id: string) {
    const cfg = await loadCfg(db, tenantId);
    const a = await repo.find(db, tenantId, id);
    if (!a) throw notFound('Agendamento não encontrado', 'APPOINTMENT_NOT_FOUND');
    return toDto(a, cfg.tenant.timezone);
  },

  async create(tenantId: string, b: { serviceId: string; professionalId?: string; name: string; phone: string; date: string; time?: string }, now = new Date()) {
    const { row, tz } = await withTransaction((tx) => book(tx, { tenantId, ...b, actor: 'owner', now }));
    return toDto(row, tz);
  },

  /** Editar / mudar status / reagendar. Concluir e cancelar funcionam com servico inativo. */
  async update(tenantId: string, id: string, p: OwnerPatch, now = new Date()) {
    return withTransaction(async (tx) => {
      const cfg = await loadCfg(tx, tenantId);
      const tz = cfg.tenant.timezone;
      const a = await repo.find(tx, tenantId, id, true);
      if (!a) throw notFound('Agendamento não encontrado', 'APPOINTMENT_NOT_FOUND');
      const target: Status = p.status ?? a.status;
      if (!canTransition(a.status, target)) throw conflict('INVALID_TRANSITION', `Não é possível mudar de ${a.status} para ${target}`);
      const moving = p.date !== undefined || p.time !== undefined || p.professionalId !== undefined;
      if (moving && target !== 'active') throw conflict('NOT_ACTIVE', 'Só é possível reagendar agendamentos ativos');

      const service = await repo.getService(tx, tenantId, a.serviceId);
      if (!service) throw notFound('Serviço não encontrado', 'SERVICE_NOT_FOUND');

      const set: Partial<ApptRow> = {};
      if (moving) {
        const cur = localParts(a.startsAt, tz);
        const pl = await place(tx, {
          cfg, service, professionalId: p.professionalId ?? a.professionalId, date: p.date ?? cur.date,
          time: p.time ?? (a.allDay ? null : cur.time), actor: 'owner', excludeId: a.id, now,
          strictPro: p.professionalId !== undefined,
        });
        Object.assign(set, {
          startsAt: pl.startsAt, endsAt: pl.endsAt, allDay: pl.allDay, exclusive: pl.exclusive,
          professionalId: pl.professional.id, professionalName: pl.professional.name, durationMinutes: pl.durationMinutes,
        });
      } else if (target === 'active' && a.status !== 'active') {
        await recheckStored(tx, cfg, a, service); // reativar revalida conflito
      }

      if (target !== a.status) {
        set.status = target;
        if (target === 'cancelled') Object.assign(set, { cancelledAt: now, cancelledBy: 'owner' });
        else if (target === 'active') Object.assign(set, { cancelledAt: null, cancelledBy: null });
      }
      if (Object.keys(set).length === 0) return toDto(a, tz);
      const row = await guardInsert(() => repo.update(tx, tenantId, id, set));
      return toDto(row!, tz);
    });
  },

  /** Resumo para o dashboard: contagens por status, receita realizada (concluidos) e prevista (ativos). */
  async summary(tenantId: string, q: { from?: string; to?: string }, now = new Date()) {
    const cfg = await loadCfg(db, tenantId);
    const tz = cfg.tenant.timezone;
    const today = localParts(now, tz).date;
    const from = q.from ?? `${today.slice(0, 8)}01`;
    const to = q.to ?? addDays(today, 0);
    if (!isDate(from) || !isDate(to) || to < from) throw validation('Período inválido');
    const [fromD, toD] = [dayBounds(from, tz).from, dayBounds(to, tz).to];
    const [byStatus, top, todayRows] = await Promise.all([
      repo.summary(tenantId, fromD, toD),
      repo.revenueByService(tenantId, fromD, toD),
      repo.summary(tenantId, dayBounds(today, tz).from, dayBounds(today, tz).to),
    ]);
    const pick = (s: string, rows = byStatus) => rows.find((r) => r.status === s);
    const num = (r?: { n: number }) => r?.n ?? 0;
    const rev = (r?: { revenue: string }) => Number(r?.revenue ?? 0);
    return {
      from, to,
      counts: { active: num(pick('active')), completed: num(pick('completed')), cancelled: num(pick('cancelled')), noShow: num(pick('no_show')) },
      revenueCompleted: rev(pick('completed')),
      revenueExpected: rev(pick('active')),
      today: { date: today, active: num(pick('active', todayRows)), completed: num(pick('completed', todayRows)) },
      topServices: top.map((t) => ({ serviceName: t.serviceName, count: t.n, revenue: Number(t.revenue) })),
    };
  },
};
