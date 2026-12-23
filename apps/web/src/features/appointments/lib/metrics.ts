import type { AppointmentsSummary } from '../api/appointmentsApi';

export interface TenantMetrics {
  totalRevenue: number;
  activeAppointmentsCount: number;
  todayAppointmentsCount: number;
  completedCount: number;
}

export const toMetrics = (s: AppointmentsSummary | undefined): TenantMetrics => ({
  totalRevenue: (s?.revenueCompleted ?? 0) + (s?.revenueExpected ?? 0),
  activeAppointmentsCount: s?.counts.active ?? 0,
  todayAppointmentsCount: s?.today.active ?? 0,
  completedCount: s?.counts.completed ?? 0,
});
