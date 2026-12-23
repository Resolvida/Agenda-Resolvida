type AdminMetricsProps = {
  metrics: {
    totalRevenue: number;
    activeAppointmentsCount: number;
    todayAppointmentsCount: number;
    completedCount: number;
  };
};

export const AdminMetrics = ({ metrics }: AdminMetricsProps) => (
  <div className="grid grid-cols-3 gap-2">
    <div className="rounded-xl border border-admin-line/15 bg-admin-panel px-3 py-2.5">
      <p className="font-display text-lg font-semibold tabular-nums leading-none text-admin-text">
        {metrics.activeAppointmentsCount}
      </p>
      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-admin-muted">
        Confirmados
      </p>
    </div>
    <div className="rounded-xl border border-admin-line/15 bg-admin-panel px-3 py-2.5">
      <p className="font-display text-lg font-semibold tabular-nums leading-none text-admin-text">
        R$ {metrics.totalRevenue.toFixed(0)}
      </p>
      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-admin-muted">
        Previsto
      </p>
    </div>
    <div className="rounded-xl border border-admin-line/15 bg-admin-panel px-3 py-2.5">
      <p className="font-display text-lg font-semibold tabular-nums leading-none text-admin-text">
        {metrics.todayAppointmentsCount}
      </p>
      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-admin-muted">
        Hoje
      </p>
    </div>
  </div>
);
