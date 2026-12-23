import { useState } from 'react';
import { format } from 'date-fns';
import type { Tenant } from '@/shared/types/domain';
import type { AdminTheme } from '@/features/admin/hooks/useAdminTheme';
import { useAppointmentMutations, useAppointments, useAppointmentsSummary } from '../hooks/useAppointments';
import { toMetrics } from '../lib/metrics';
import { AgendaDay } from './AgendaDay';

export function AppointmentsTab({ tenant, theme, onCopyLink }: { tenant: Tenant; theme: AdminTheme; onCopyLink: () => void }) {
  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const { data: appointments = [] } = useAppointments(tenant.id);
  const { setStatus } = useAppointmentMutations(tenant.id);
  const metrics = toMetrics(useAppointmentsSummary(tenant.id).data);

  const handleCancel = async (id: string) => {
    await setStatus.mutateAsync({ id, status: 'cancelled' });
  };

  return (
    <AgendaDay
      appointments={appointments}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
      tenantName={tenant.name}
      openWeekdays={tenant.settings.openWeekdays}
      metrics={metrics}
      theme={theme}
      onCancel={handleCancel}
      onCopyLink={onCopyLink}
    />
  );
}
