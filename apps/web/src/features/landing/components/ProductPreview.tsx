import {
  BarChart3,
  CalendarDays,
  Clock3,
  Palette,
  Scissors,
  Settings2,
  Users,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';

const appointments = [
  {
    time: '10:00',
    client: 'Lucas Ferreira',
    service: 'Combo Corte + Barba + Cerveja',
    professional: 'Carlos',
    status: 'Concluído',
    tone: 'done' as const,
  },
  {
    time: '11:30',
    client: 'Horário livre',
    service: 'Corte Degradê & Tesoura',
    professional: 'Rodrigo',
    status: 'Disponível',
    tone: 'free' as const,
  },
  {
    time: '15:00',
    client: 'Gabriel Souza',
    service: 'Corte Degradê & Tesoura',
    professional: 'Rodrigo',
    status: 'Confirmado',
    tone: 'active' as const,
  },
  {
    time: '16:40',
    client: 'Horário livre',
    service: 'Barba Terapia',
    professional: 'Carlos',
    status: 'Disponível',
    tone: 'free' as const,
  },
];

const navItems = [
  { label: 'Agenda', icon: CalendarDays, active: true },
  { label: 'Serviços', icon: Scissors, active: false },
  { label: 'Equipe', icon: Users, active: false },
  { label: 'Horários', icon: Clock3, active: false },
  { label: 'Aparência', icon: Palette, active: false },
];

const statusStyles = {
  done: 'border-lp-offwhite/10 bg-lp-offwhite/5 text-lp-muted',
  active: 'border-lp-champagne/25 bg-lp-champagne/10 text-lp-champagne',
  free: 'border-lp-offwhite/10 bg-transparent text-lp-muted',
};

/**
 * Prévia visual do painel administrativo. Os dados vêm das páginas demo
 * existentes; a peça é ilustrativa e não executa ações.
 */
export const ProductPreview = () => {
  return (
    <div className="overflow-hidden rounded-2xl border border-lp-offwhite/10 bg-lp-graphite">
      <div className="flex items-center gap-2 border-b border-lp-offwhite/10 bg-lp-charcoal/70 px-4 py-3">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-lp-offwhite/20" />
          <span className="h-2 w-2 rounded-full bg-lp-offwhite/20" />
          <span className="h-2 w-2 rounded-full bg-lp-offwhite/20" />
        </span>
        <span className="ml-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-lp-muted">
          Painel
        </span>
        <span className="ml-auto rounded-full border border-lp-champagne/25 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-lp-champagne">
          Prévia ilustrativa
        </span>
      </div>

      <div className="grid sm:grid-cols-[148px_1fr]">
        <aside className="hidden border-r border-lp-offwhite/10 p-3 sm:block">
          <p className="px-2 pb-2 text-[9px] font-semibold uppercase tracking-[0.22em] text-lp-muted/85">
            Gestão
          </p>
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.label}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]',
                    item.active
                      ? 'bg-lp-champagne/10 font-semibold text-lp-champagne'
                      : 'text-lp-muted/90',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.label}
                </span>
              );
            })}
          </div>

          <div className="mt-5 rounded-lg border border-lp-offwhite/10 p-2.5">
            <p className="text-[9px] leading-relaxed text-lp-muted">
              Barbearia Vintage Club
            </p>
            <p className="mt-1 text-[9px] text-lp-muted">Plano Profissional</p>
          </div>
        </aside>

        <div className="min-w-0 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-lp-muted/85">
                Hoje
              </p>
              <p className="mt-0.5 font-serif text-lg leading-tight text-lp-offwhite">
                Agenda do dia
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border border-lp-offwhite/10 px-2 py-1 text-[9px] text-lp-muted">
              <Settings2 className="h-2.5 w-2.5" aria-hidden="true" />
              Filtrar
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[
              { value: '2', label: 'Confirmados' },
              { value: 'R$ 140', label: 'Previsto' },
              { value: '4', label: 'Horários' },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg border border-lp-offwhite/10 bg-lp-charcoal/30 px-2 py-2"
              >
                <p className="font-display text-sm font-semibold text-lp-offwhite">{metric.value}</p>
                <p className="mt-0.5 text-[8px] uppercase tracking-wide text-lp-muted/85">
                  {metric.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5">
            {appointments.map((appointment) => (
              <div
                key={`${appointment.time}-${appointment.client}`}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-2.5 py-2',
                  statusStyles[appointment.tone],
                )}
              >
                <span className="w-8 shrink-0 font-display text-[10px] font-semibold">
                  {appointment.time}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[10px] font-semibold text-lp-offwhite/85">
                    {appointment.client}
                  </span>
                  <span className="block truncate text-[9px] opacity-70">
                    {appointment.service} · {appointment.professional}
                  </span>
                </span>
                <span className="shrink-0 text-[8px] font-semibold uppercase tracking-wide opacity-80">
                  {appointment.status}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2 rounded-lg border border-lp-offwhite/10 px-2.5 py-2">
            <BarChart3 className="h-3.5 w-3.5 shrink-0 text-lp-champagne" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-[9px] text-lp-muted">
              Ocupação da semana
            </p>
            <div className="flex items-end gap-1" aria-hidden="true">
              {[40, 65, 52, 78, 90, 70].map((height, index) => (
                <span
                  key={index}
                  className="w-1.5 rounded-sm bg-lp-champagne/60"
                  style={{ height: `${Math.round(height / 5)}px` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductPreview;
