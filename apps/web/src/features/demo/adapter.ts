/**
 * Adapter do modo demonstrativo: implementa, em memória, as rotas REST usadas pelo front para os
 * tenants fictícios (mock-data). Nada aqui toca a API; os dados somem ao recarregar a página.
 */
import { format } from 'date-fns';
import { ApiError, type DemoRouter } from '@/shared/lib/http';
import type { Appointment, BusinessSettings, Professional, Service, Tenant } from '@/shared/types/domain';
import { INITIAL_APPOINTMENTS, INITIAL_PROFESSIONALS, INITIAL_SERVICES, INITIAL_TENANTS } from './mock-data';
import { generateSlots, isPastSlot } from './slots';

const store = {
  tenants: INITIAL_TENANTS.map((t): Tenant => ({ ...t, subscriptionStatus: 'active', accessAllowed: true })),
  services: [...INITIAL_SERVICES],
  professionals: [...INITIAL_PROFESSIONALS],
  appointments: [...INITIAL_APPOINTMENTS],
};

type Body = Record<string, unknown>;
type Req = { method: string; path: string; query?: Record<string, string | number | boolean | null | undefined>; body?: unknown };

const fail = (status: number, code: string, message: string) => new ApiError(status, code, message);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const activeFirst = <T extends { active: boolean }>(items: T[]) => items.filter((i) => i.active);

const tenantBySlug = (slug: string) => {
  const tenant = store.tenants.find((t) => t.slug === slug);
  if (!tenant) throw fail(404, 'NOT_FOUND', 'Estabelecimento não encontrado.');
  return tenant;
};
const tenantById = (id: string) => {
  const tenant = store.tenants.find((t) => t.id === id);
  if (!tenant) throw fail(404, 'NOT_FOUND', 'Estabelecimento não encontrado.');
  return tenant;
};

/** Formato de GET /tenants/:id da API (billing aninhado). */
const tenantDto = ({ plan, subscriptionStatus, trialEndsAt, currentPeriodEnd, billingMethod, accessAllowed, ...rest }: Tenant) => ({
  ...rest,
  billing: { plan, status: subscriptionStatus, trialEndsAt, currentPeriodEnd: currentPeriodEnd ?? null, method: billingMethod ?? null, accessAllowed: accessAllowed ?? true },
});

const busyCount = (tenant: Tenant, service: Service, date: string, time: string | null, professionalId?: string) =>
  store.appointments.filter((a) => {
    if (a.tenantId !== tenant.id || a.date !== date || a.status !== 'active') return false;
    if (time !== null && a.time !== time) return false;
    if (tenant.settings.bookingMode === 'day' || service.capacity > 1) return a.serviceId === service.id;
    return professionalId ? a.professionalId === professionalId : true;
  }).length;

const availability = (tenant: Tenant, q: Req['query']) => {
  const service = store.services.find((s) => s.id === q?.serviceId && s.tenantId === tenant.id);
  if (!service) throw fail(404, 'SERVICE_NOT_FOUND', 'Serviço não encontrado.');
  const date = str(q?.date);
  const day = new Date(`${date}T00:00:00`);
  const professionalId = q?.professionalId ? String(q.professionalId) : undefined;

  if (tenant.settings.bookingMode === 'day') {
    const open = tenant.settings.openWeekdays.includes(day.getDay()) && date >= format(new Date(), 'yyyy-MM-dd');
    return { mode: 'day', date, open, remaining: open ? Math.max(0, service.capacity - busyCount(tenant, service, date, null)) : 0 };
  }
  const now = new Date();
  const slots = generateSlots(tenant.settings, day, service.durationMinutes)
    .filter((time) => !isPastSlot(date, time, now))
    .filter((time) => service.capacity - busyCount(tenant, service, date, time, professionalId) > 0);
  return { mode: 'time', date, open: slots.length > 0, slots };
};

const summary = (tenant: Tenant) => {
  const mine = store.appointments.filter((a) => a.tenantId === tenant.id);
  const today = format(new Date(), 'yyyy-MM-dd');
  const count = (status: Appointment['status'], list = mine) => list.filter((a) => a.status === status).length;
  const revenue = (status: Appointment['status']) => mine.filter((a) => a.status === status).reduce((sum, a) => sum + a.price, 0);
  const todays = mine.filter((a) => a.date === today);
  return {
    counts: { active: count('active'), completed: count('completed'), cancelled: count('cancelled'), noShow: count('no_show') },
    revenueCompleted: revenue('completed'),
    revenueExpected: revenue('active'),
    today: { date: today, active: count('active', todays), completed: count('completed', todays) },
    topServices: [],
  };
};

const publicDto = (a: Appointment) => ({
  id: a.id, serviceName: a.serviceName, professionalName: a.professionalName ?? null, date: a.date, time: a.time,
  allDay: a.allDay ?? false, price: a.price, status: a.status,
});

const book = (tenant: Tenant, body: Body) => {
  const service = store.services.find((s) => s.id === body.serviceId && s.tenantId === tenant.id);
  if (!service) throw fail(404, 'SERVICE_NOT_FOUND', 'Serviço não encontrado.');
  const date = str(body.date);
  const isDay = tenant.settings.bookingMode === 'day';
  const time = isDay ? '00:00' : str(body.time);
  const professionalId = body.professionalId ? String(body.professionalId) : undefined;
  if (busyCount(tenant, service, date, isDay ? null : time, professionalId) >= service.capacity) {
    throw fail(409, 'SLOT_TAKEN', 'Horário indisponível.');
  }
  const pro = store.professionals.find((p) => p.id === professionalId);
  const appointment: Appointment = {
    id: `demo-appt-${Date.now()}`,
    tenantId: tenant.id,
    serviceId: service.id,
    serviceName: service.name,
    professionalId: pro?.id ?? null,
    professionalName: pro?.name ?? null,
    clientName: str(body.name).trim(),
    clientPhone: str(body.phone).replace(/\D/g, ''),
    date,
    time,
    allDay: isDay,
    status: 'active',
    price: service.price,
    createdAt: new Date().toISOString(),
  };
  store.appointments = [appointment, ...store.appointments];
  return { manageToken: appointment.id, appointment: publicDto(appointment) };
};

const patchAppointment = (id: string, patch: Body) => {
  const index = store.appointments.findIndex((a) => a.id === id);
  if (index < 0) throw fail(404, 'NOT_FOUND', 'Agendamento não encontrado.');
  store.appointments[index] = { ...store.appointments[index], ...(patch as Partial<Appointment>) };
  return store.appointments[index];
};

const handle = async ({ method, path, query, body: rawBody }: Req): Promise<unknown> => {
  const body = (rawBody ?? {}) as Body;
  const seg = path.split('/').filter(Boolean);
  const m = method.toUpperCase();

  if (seg[0] === 'public' && seg[1] === 'booking') {
    const index = store.appointments.findIndex((x) => x.id === seg[2]);
    if (index < 0) throw fail(404, 'APPOINTMENT_NOT_FOUND', 'Agendamento não encontrado.');
    const appt = store.appointments[index];
    const tenant = tenantById(appt.tenantId ?? '');
    if (seg[3] === 'cancel') return publicDto(patchAppointment(appt.id, { status: 'cancelled' }));
    if (seg[3] === 'reschedule') {
      return publicDto(patchAppointment(appt.id, { date: str(body.date), ...(body.time ? { time: str(body.time) } : {}) }));
    }
    return {
      tenant: { name: tenant.name, slug: tenant.slug, phone: tenant.phone },
      appointment: publicDto(appt),
      canChange: appt.status === 'active',
    };
  }

  if (seg[0] === 'public') {
    const tenant = tenantBySlug(decodeURIComponent(seg[1]));
    if (seg.length === 2) {
      const { settings } = tenant;
      return {
        canBook: true,
        tenant: {
          name: tenant.name, slug: tenant.slug, segment: tenant.segment, phone: tenant.phone, logoUrl: tenant.logoUrl ?? null,
          primaryColor: tenant.primaryColor, siteStyle: tenant.siteStyle, bio: tenant.bio, address: tenant.address,
        },
        booking: {
          mode: settings.bookingMode, openWeekdays: settings.openWeekdays,
          minNoticeMinutes: settings.minNoticeMinutes, maxAdvanceDays: settings.maxAdvanceDays,
        },
        services: activeFirst(store.services.filter((s) => s.tenantId === tenant.id)),
        professionals: activeFirst(store.professionals.filter((p) => p.tenantId === tenant.id)),
      };
    }
    if (seg[2] === 'availability') return availability(tenant, query);
    if (seg[2] === 'booking' && m === 'POST') return book(tenant, body);
  }

  if (seg[0] === 'tenants') {
    const tenant = tenantById(seg[1]);
    const sub = seg[2];
    if (!sub) {
      if (m === 'PATCH') Object.assign(tenant, body);
      return tenantDto(tenant);
    }
    if (sub === 'settings') {
      if (m === 'PATCH') tenant.settings = { ...tenant.settings, ...(body as Partial<BusinessSettings>) };
      return tenant.settings;
    }
    if (sub === 'services') {
      if (m === 'GET') return { data: store.services.filter((s) => s.tenantId === tenant.id).sort((a, b) => a.sortOrder - b.sortOrder) };
      if (m === 'POST') {
        const created = { ...(body as unknown as Service), id: `demo-srv-${Date.now()}`, tenantId: tenant.id, sortOrder: store.services.length + 1 };
        store.services = [...store.services, created];
        return created;
      }
      const index = store.services.findIndex((s) => s.id === seg[3]);
      if (index < 0) throw fail(404, 'NOT_FOUND', 'Serviço não encontrado.');
      if (m === 'DELETE') { store.services = store.services.filter((s) => s.id !== seg[3]); return undefined; }
      store.services[index] = { ...store.services[index], ...(body as Partial<Service>) };
      return store.services[index];
    }
    if (sub === 'professionals') {
      if (m === 'GET') return { data: store.professionals.filter((p) => p.tenantId === tenant.id) };
      if (m === 'POST') {
        const created = { ...(body as unknown as Professional), id: `demo-pro-${Date.now()}`, tenantId: tenant.id };
        store.professionals = [...store.professionals, created];
        return created;
      }
      if (m === 'DELETE') { store.professionals = store.professionals.filter((p) => p.id !== seg[3]); return undefined; }
    }
    if (sub === 'appointments') {
      if (m === 'GET' && seg[3] === 'summary') return summary(tenant);
      if (m === 'GET') {
        const data = store.appointments.filter((a) => a.tenantId === tenant.id);
        return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
      }
      if (m === 'PATCH') return patchAppointment(seg[3], body);
    }
  }

  throw fail(404, 'NOT_FOUND', 'Rota indisponível no modo demonstração.');
};

export const demoTenants = (): Tenant[] => store.tenants;

export const demoRouter: Pick<DemoRouter, 'handle'> = { handle };
