import { addDays, format } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppointmentStatus } from '@/shared/types/domain';
import { appointmentsApi } from '../api/appointmentsApi';

export const appointmentKeys = { all: (tenantId: string) => ['tenants', tenantId, 'appointments'] as const };

/** Janela da agenda: 30 dias atrás até 90 dias à frente. */
const window = () => {
  const today = new Date();
  return { from: format(addDays(today, -30), 'yyyy-MM-dd'), to: format(addDays(today, 90), 'yyyy-MM-dd') };
};

export function useAppointments(tenantId: string | undefined) {
  const { from, to } = window();
  return useQuery({
    queryKey: [...appointmentKeys.all(tenantId ?? ''), 'list', from, to],
    queryFn: () => appointmentsApi.list(tenantId as string, { from, to }),
    enabled: Boolean(tenantId),
  });
}

export function useAppointmentsSummary(tenantId: string | undefined) {
  const { from, to } = window();
  return useQuery({
    queryKey: [...appointmentKeys.all(tenantId ?? ''), 'summary', from, to],
    queryFn: () => appointmentsApi.summary(tenantId as string, { from, to }),
    enabled: Boolean(tenantId),
  });
}

export function useAppointmentMutations(tenantId: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: appointmentKeys.all(tenantId) });
  return {
    setStatus: useMutation({
      mutationFn: (v: { id: string; status: AppointmentStatus }) => appointmentsApi.update(tenantId, v.id, { status: v.status }),
      onSuccess: invalidate,
    }),
  };
}
