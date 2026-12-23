import { db, withTransaction } from '../../db/client.js';
import { AppError, notFound } from '../../shared/errors.js';
import { subscriptionAllows } from '../../shared/access.js';
import { hashToken } from '../../shared/security/tokens.js';
import { localStorage } from '../../shared/storage.js';
import { addDays, dayBounds, dayRemaining, gridSlots, isDate, localParts, resolveSlot, zonedToUtc } from '../scheduling/engine.js';
import { schedulingRepository as srepo } from '../scheduling/scheduling.repository.js';
import { book, guardInsert, loadCfg, place, rulesOf, toDto } from '../scheduling/scheduling.service.js';
import { bookingPublicRepository as repo } from './booking-public.repository.js';

/** Antiabuso: maximo de agendamentos ativos e futuros por telefone em cada negocio. */
export const MAX_ACTIVE_PER_PHONE = 3;

const subscriptionRequired = () => new AppError(402, 'SUBSCRIPTION_REQUIRED', 'Este negócio não está recebendo agendamentos no momento');

async function load(slug: string) {
  const r = await repo.findBySlug(slug);
  if (!r) throw notFound('Negócio não encontrado', 'TENANT_NOT_FOUND');
  return { ...r, canBook: subscriptionAllows(r.subscription) };
}

export const bookingPublicService = {
  async page(slug: string) {
    const { tenant: t, settings: s, canBook } = await load(slug);
    const [svcs, pros] = await Promise.all([repo.activeServices(t.id), repo.activeProfessionals(t.id)]);
    return {
      canBook,
      tenant: {
        name: t.name, slug: t.slug, segment: t.segment, phone: t.phone, logoUrl: t.logoKey ? localStorage.urlFor(t.logoKey) : null,
        primaryColor: t.primaryColor, siteStyle: t.siteStyle, bio: t.bio, address: t.address, timezone: t.timezone,
      },
      booking: {
        mode: s.bookingMode, openTime: s.openTime?.slice(0, 5) ?? null, closeTime: s.closeTime?.slice(0, 5) ?? null,
        lunchStart: s.lunchStart?.slice(0, 5) ?? null, lunchEnd: s.lunchEnd?.slice(0, 5) ?? null,
        slotIntervalMinutes: s.slotIntervalMinutes, openWeekdays: s.openWeekdays,
        minNoticeMinutes: s.minNoticeMinutes, maxAdvanceDays: s.maxAdvanceDays, maxActivePerPhone: MAX_ACTIVE_PER_PHONE,
      },
      services: svcs.map((v) => ({
        id: v.id, name: v.name, description: v.description, durationMinutes: v.durationMinutes, price: Number(v.price), capacity: v.capacity,
      })),
      professionals: pros.map((p) => ({ id: p.id, name: p.name, roleTitle: p.roleTitle })),
    };
  },

  /** Slots LIVRES (modo horario) ou vagas restantes (modo dia), calculados na API. */
  async availability(slug: string, q: { date: string; serviceId: string; professionalId?: string }, now = new Date()) {
    const { tenant: t, canBook } = await load(slug);
    if (!canBook) throw subscriptionRequired();
    const cfg = await loadCfg(db, t.id);
    const rules = rulesOf(cfg.settings), tz = t.timezone;
    const service = await srepo.getService(db, t.id, q.serviceId);
    if (!service || !service.active || service.archivedAt) throw notFound('Serviço não encontrado', 'SERVICE_NOT_FOUND');
    if (!isDate(q.date)) throw new AppError(422, 'VALIDATION_ERROR', 'Data inválida');

    const pros = await srepo.activeProfessionals(db, t.id);
    if (q.professionalId && !pros.some((p) => p.id === q.professionalId)) throw notFound('Profissional não encontrado', 'PROFESSIONAL_NOT_FOUND');

    const today = localParts(now, tz).date;
    const open = q.date >= today && q.date <= addDays(today, cfg.settings.maxAdvanceDays) && pros.length > 0 && !(await srepo.isClosed(db, t.id, q.date))
      && rules.openWeekdays.includes(new Date(`${q.date}T00:00:00Z`).getUTCDay());
    const { from, to } = dayBounds(q.date, tz);

    if (rules.bookingMode === 'day') {
      const remaining = open ? dayRemaining(service.capacity, await srepo.dayCount(db, t.id, service.id, from, to)) : 0;
      return { mode: 'day' as const, date: q.date, open, remaining };
    }
    if (!open) return { mode: 'time' as const, date: q.date, open, slots: [] as string[] };

    const busy = await srepo.busy(db, t.id, from, to);
    const minStart = now.getTime() + cfg.settings.minNoticeMinutes * 60_000;
    const slots = gridSlots(q.date, rules, service.durationMinutes).filter((time) => {
      const startMs = zonedToUtc(q.date, time, tz).getTime();
      if (startMs < minStart) return false;
      return resolveSlot({
        startMs, endMs: startMs + service.durationMinutes * 60_000, service, busy, professionalId: q.professionalId ?? null, activePros: pros,
      }).ok;
    });
    return { mode: 'time' as const, date: q.date, open, slots };
  },

  async book(slug: string, b: { serviceId: string; professionalId?: string; name: string; phone: string; date: string; time?: string }, now = new Date()) {
    const { tenant: t, canBook } = await load(slug);
    if (!canBook) throw subscriptionRequired();
    const { row, manageToken, tz } = await withTransaction((tx) =>
      book(tx, { tenantId: t.id, ...b, actor: 'client', now, withToken: true, maxActivePerPhone: MAX_ACTIVE_PER_PHONE }),
    );
    return { manageToken: manageToken!, appointment: publicDto(row, tz) };
  },

  /** Consulta pelo manageToken (nunca por telefone: sem enumeracao). */
  async lookup(token: string, now = new Date()) {
    const a = await srepo.findByManageHash(db, hashToken(token));
    if (!a) throw notFound('Agendamento não encontrado', 'APPOINTMENT_NOT_FOUND');
    const cfg = await loadCfg(db, a.tenantId);
    return { tenant: { name: cfg.tenant.name, slug: cfg.tenant.slug, phone: cfg.tenant.phone }, appointment: publicDto(a, cfg.tenant.timezone), canChange: a.status === 'active' && changeable(a, cfg, now) };
  },

  async cancel(token: string, now = new Date()) {
    return withTransaction(async (tx) => {
      const a = await srepo.findByManageHash(tx, hashToken(token), true);
      if (!a || a.status !== 'active') throw notFound('Agendamento não encontrado', 'APPOINTMENT_NOT_FOUND');
      const cfg = await loadCfg(tx, a.tenantId);
      if (!changeable(a, cfg, now)) throw tooLate();
      const row = await srepo.update(tx, a.tenantId, a.id, { status: 'cancelled', cancelledAt: now, cancelledBy: 'client' });
      return publicDto(row!, cfg.tenant.timezone);
    });
  },

  async reschedule(token: string, b: { date: string; time?: string }, now = new Date()) {
    return withTransaction(async (tx) => {
      const a = await srepo.findByManageHash(tx, hashToken(token), true);
      if (!a || a.status !== 'active') throw notFound('Agendamento não encontrado', 'APPOINTMENT_NOT_FOUND');
      const cfg = await loadCfg(tx, a.tenantId);
      if (!subscriptionAllows(cfg.subscription)) throw subscriptionRequired();
      if (!changeable(a, cfg, now)) throw tooLate();
      const service = await srepo.getService(tx, a.tenantId, a.serviceId);
      if (!service || !service.active || service.archivedAt) throw notFound('Serviço não encontrado', 'SERVICE_NOT_FOUND');
      const pl = await place(tx, { cfg, service, professionalId: a.professionalId, strictPro: false, date: b.date, time: b.time, actor: 'client', excludeId: a.id, now });
      const row = await guardInsert(() =>
        srepo.update(tx, a.tenantId, a.id, {
          startsAt: pl.startsAt, endsAt: pl.endsAt, allDay: pl.allDay, exclusive: pl.exclusive,
          professionalId: pl.professional.id, professionalName: pl.professional.name, durationMinutes: pl.durationMinutes,
        }),
      );
      return publicDto(row!, cfg.tenant.timezone);
    });
  },
};

const tooLate = () => new AppError(409, 'TOO_LATE', 'Prazo para alterar este agendamento já passou');

/** Regra: horario => antecedencia minima (2h por padrao); dia => ate o dia anterior. */
function changeable(a: Parameters<typeof toDto>[0], cfg: Awaited<ReturnType<typeof loadCfg>>, now: Date): boolean {
  const tz = cfg.tenant.timezone;
  if (a.allDay) return localParts(a.startsAt, tz).date > localParts(now, tz).date;
  return a.startsAt.getTime() - now.getTime() >= cfg.settings.minNoticeMinutes * 60_000;
}

/** Visao publica: sem telefone/ids internos do cliente. */
function publicDto(a: Parameters<typeof toDto>[0], tz: string) {
  const d = toDto(a, tz);
  return {
    id: d.id, serviceName: d.serviceName, professionalName: d.professionalName, date: d.date, time: d.time,
    allDay: d.allDay, price: d.price, status: d.status,
  };
}
