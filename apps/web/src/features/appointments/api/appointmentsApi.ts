import { http } from '@/shared/lib/http';
import type { Appointment, AppointmentStatus } from '@/shared/types/domain';

export interface AppointmentsQuery {
  from: string;
  to: string;
  status?: AppointmentStatus;
}

interface Page {
  data: Appointment[];
  meta: { page: number; pageSize: number; total: number };
}

/** GET /tenants/:id/appointments/summary (agregado calculado no servidor). */
export interface AppointmentsSummary {
  counts: { active: number; completed: number; cancelled: number; noShow: number };
  revenueCompleted: number;
  revenueExpected: number;
  today: { date: string; active: number; completed: number };
  topServices: Array<{ serviceName: string; count: number; revenue: number }>;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 10; // ponytail: janela de 120 dias limitada a 1000 itens; usar paginação na UI se passar disso

export const appointmentsApi = {
  list: async (tenantId: string, q: AppointmentsQuery) => {
    const path = `/tenants/${tenantId}/appointments`;
    const first = await http.get<Page>(path, { ...q, page: 1, pageSize: PAGE_SIZE });
    const pages = Math.min(MAX_PAGES, Math.ceil(first.meta.total / PAGE_SIZE));
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pages - 1) }, (_, i) => http.get<Page>(path, { ...q, page: i + 2, pageSize: PAGE_SIZE })),
    );
    return [first, ...rest].flatMap((p) => p.data);
  },
  summary: (tenantId: string, q: { from: string; to: string }) =>
    http.get<AppointmentsSummary>(`/tenants/${tenantId}/appointments/summary`, q),
  update: (tenantId: string, id: string, patch: { status?: AppointmentStatus; date?: string; time?: string; professionalId?: string }) =>
    http.patch<Appointment>(`/tenants/${tenantId}/appointments/${id}`, patch),
};
