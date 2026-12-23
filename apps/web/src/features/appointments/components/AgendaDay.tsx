import { useMemo, useState } from 'react';
import { addDays, format, isToday, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Copy,
  MessageSquare,
  Phone,
  Settings2,
  Trash2,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet';
import { AppointmentCard } from '@/features/appointments/components/AppointmentCard';
import { AdminMetrics } from '@/features/admin/components/AdminMetrics';
import { formatStoredPhone, toWhatsappNumber } from '@/shared/lib/phone';
import type { Appointment } from '@/shared/types/domain';
import { cn } from '@/shared/lib/utils';
import { errorMessage } from '@/shared/lib/errors';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

type AgendaDayProps = {
  appointments: Appointment[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  tenantName: string;
  openWeekdays: number[];
  metrics: {
    totalRevenue: number;
    activeAppointmentsCount: number;
    todayAppointmentsCount: number;
    completedCount: number;
  };
  theme: 'dark' | 'light';
  onCancel: (id: string) => Promise<void>;
  onCopyLink: () => void;
};

type StatusFilter = 'all' | Appointment['status'];

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Confirmados' },
  { value: 'completed', label: 'Concluídos' },
  { value: 'cancelled', label: 'Cancelados' },
];

export const AgendaDay = ({
  appointments,
  selectedDate,
  onSelectDate,
  tenantName,
  openWeekdays,
  metrics,
  theme,
  onCancel,
  onCopyLink,
}: AgendaDayProps) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [professionalFilter, setProfessionalFilter] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);

  const date = parseISO(selectedDate);

  const visibleDates = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const candidates = Array.from({ length: 14 }, (_, index) => addDays(today, index))
      .filter((day) => openWeekdays.includes(day.getDay()))
      .slice(0, 8);
    const list = candidates.length > 0 ? candidates : Array.from({ length: 8 }, (_, i) => addDays(today, i));
    const alreadyIncluded = list.some((day) => format(day, 'yyyy-MM-dd') === selectedDate);
    return alreadyIncluded ? list : [parseISO(selectedDate), ...list].slice(0, 8);
  }, [openWeekdays, selectedDate]);

  const dayAppointments = useMemo(
    () => appointments
      .filter((appt) => appt.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedDate]
  );

  const professionals = useMemo(() => {
    const map = new Map<string, string>();
    appointments.forEach((appt) => {
      if (appt.professionalId && appt.professionalName) {
        map.set(appt.professionalId, appt.professionalName);
      }
    });
    return [...map.entries()];
  }, [appointments]);

  const filteredAppointments = dayAppointments.filter((appt) => {
    const matchesStatus = statusFilter === 'all' || appt.status === statusFilter;
    const matchesProfessional = professionalFilter === 'all' || appt.professionalId === professionalFilter;
    return matchesStatus && matchesProfessional;
  });

  const detailsAppointment = appointments.find((appt) => appt.id === detailsId) ?? null;
  const detailsWhatsappText = detailsAppointment
    ? encodeURIComponent(
        `Olá, ${detailsAppointment.clientName}! Sobre seu agendamento de ${detailsAppointment.serviceName} em ${format(date, 'dd/MM/yyyy')}.`
      )
    : '';

  const weekBars = useMemo(() => {
    const monday = new Date(date);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + index);
      const value = format(day, 'yyyy-MM-dd');
      return {
        label: format(day, 'EEE', { locale: ptBR }).replace('.', '').slice(0, 3),
        count: appointments.filter((appt) => appt.date === value && appt.status !== 'cancelled').length,
      };
    });
  }, [appointments, date]);

  const maxWeekCount = Math.max(1, ...weekBars.map((bar) => bar.count));

  const handleCancel = (id: string) => setCancelId(id);

  const confirmCancel = async () => {
    if (!cancelId) return;
    try {
      await onCancel(cancelId);
      toast.success('Agendamento cancelado');
      setDetailsId(null);
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível cancelar o agendamento. Tente novamente.'));
    } finally {
      setCancelId(null);
    }
  };

  return (
    <section className="min-w-0">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-admin-muted">
              {selectedDate === format(new Date(), 'yyyy-MM-dd') ? 'Hoje' : format(date, 'EEEE', { locale: ptBR })}
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold leading-tight text-admin-text sm:text-2xl">
              Agenda do dia
            </h2>
            <p className="mt-1 truncate text-[11px] capitalize text-admin-muted">
              {format(date, "EEEE, d 'de' MMMM", { locale: ptBR })} · {dayAppointments.length}{' '}
              {dayAppointments.length === 1 ? 'agendamento' : 'agendamentos'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-medium text-admin-muted transition-colors hover:bg-admin-soft/70 hover:text-admin-text"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              Filtrar
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(format(new Date(), 'yyyy-MM-dd'))}
              className="rounded-lg px-2.5 py-2 text-[11px] font-medium text-admin-muted transition-colors hover:bg-admin-soft/70 hover:text-admin-text"
            >
              Hoje
            </button>
          </div>
        </div>

        <div className="mt-3">
          <AdminMetrics metrics={metrics} />
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Próximos dias">
          {visibleDates.map((day) => {
            const value = format(day, 'yyyy-MM-dd');
            const active = value === selectedDate;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectDate(value)}
                className={cn(
                  'flex min-h-[62px] w-[66px] shrink-0 flex-col items-center justify-center rounded-xl border text-center transition-colors',
                  active
                    ? 'border-admin-line/15 bg-admin-panel text-admin-text shadow-sm ring-1 ring-admin-accent/30'
                    : 'border-transparent bg-admin-soft/50 text-admin-muted hover:bg-admin-soft'
                )}
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide">
                  {format(day, 'EEE', { locale: ptBR }).replace('.', '').slice(0, 3)}
                </span>
                <span className="font-display text-lg font-semibold leading-tight">{format(day, 'dd')}</span>
                <span className="text-[10px] uppercase">
                  {format(day, 'MMM', { locale: ptBR }).replace('.', '').slice(0, 3)}
                  {isToday(day) ? ' · hoje' : ''}
                </span>
              </button>
            );
          })}
        </div>

        {showFilters && (
        <>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9 text-xs"
            aria-expanded={showCustomDate}
            onClick={() => setShowCustomDate((open) => !open)}
          >
            <CalendarDays className="mr-1 h-3.5 w-3.5" />
            Outra data
            <ChevronDown className={cn('ml-1 h-3.5 w-3.5 transition-transform', showCustomDate && 'rotate-180')} />
          </Button>
          {showCustomDate && (
            <Input
              type="date"
              aria-label="Escolher outra data"
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value) onSelectDate(event.target.value);
              }}
              className="h-9 w-[160px] bg-admin-bg text-xs"
            />
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {professionals.length > 0 && (
              <Select value={professionalFilter} onValueChange={setProfessionalFilter}>
                <SelectTrigger aria-label="Filtrar por profissional" className="h-9 w-[160px] bg-admin-bg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Todos profissionais</SelectItem>
                  {professionals.map(([id, name]) => (
                    <SelectItem key={id} value={id} className="text-xs">{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Filtrar por status">
          {statusFilters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors',
                statusFilter === filter.value
                  ? 'border-transparent bg-admin-accent/12 text-admin-accent'
                  : 'border-transparent bg-admin-soft/50 text-admin-muted hover:text-admin-text'
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
        </>
        )}
      </div>

      <div className="space-y-1.5 p-3 sm:p-4">
        {filteredAppointments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-admin-line/15 bg-admin-soft/50 px-4 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-admin-accent/15 text-admin-accent">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-sm font-bold text-admin-text">
              {dayAppointments.length === 0 ? 'Nenhum agendamento nesta data' : 'Nenhum agendamento com esse filtro'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-admin-muted">
              {dayAppointments.length === 0
                ? 'Compartilhe seu link de agendamento para receber reservas neste dia.'
                : 'Selecione outro status ou profissional para ver os agendamentos.'}
            </p>
            {dayAppointments.length === 0 && (
              <Button size="sm" variant="outline" className="mt-4 h-10 text-xs" onClick={onCopyLink}>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copiar link de agendamento
              </Button>
            )}
          </div>
        ) : (
          filteredAppointments.map((appt) => (
            <AppointmentCard
              key={appt.id}
              appointment={appt}
              tenantName={tenantName}
              onDetails={() => setDetailsId(appt.id)}
              onCancel={() => handleCancel(appt.id)}
            />
          ))
        )}
      </div>

      <div className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-admin-line/15 px-2.5 py-2 sm:mx-4 sm:mb-4">
        <BarChart3 className="h-3.5 w-3.5 shrink-0 text-admin-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[9px] text-admin-muted">Ocupação da semana</p>
        <div className="flex items-end gap-1" aria-label="Agendamentos por dia da semana">
          {weekBars.map((bar, index) => (
            <span
              key={`${bar.label}-${index}`}
              title={`${bar.label}: ${bar.count} agendamentos`}
              className={cn(
                'w-1.5 rounded-sm',
                bar.count > 0 ? 'bg-admin-accent/70' : 'bg-admin-line/20'
              )}
              style={{ height: `${Math.max(4, Math.round((bar.count / maxWeekCount) * 24))}px` }}
            />
          ))}
        </div>
      </div>

      <Sheet open={Boolean(detailsAppointment)} onOpenChange={(open) => !open && setDetailsId(null)}>
        <SheetContent
          side="bottom"
          data-theme={theme}
          className={cn(
            'admin-shell max-h-[85vh] overflow-y-auto rounded-t-2xl border-admin-line/15 bg-admin-panel p-5 text-admin-text',
            theme === 'dark' && 'dark'
          )}
        >
          {detailsAppointment && (
            <>
              <SheetHeader>
                <SheetTitle className="font-display text-lg">Detalhes do agendamento</SheetTitle>
                <SheetDescription className="text-xs">
                  {format(parseISO(detailsAppointment.date), "EEEE, d 'de' MMMM", { locale: ptBR })}
                  {' · '}
                  {detailsAppointment.time === '00:00' ? 'dia inteiro' : detailsAppointment.time}
                </SheetDescription>
              </SheetHeader>

              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-admin-line/15 pb-3">
                  <dt className="text-xs text-admin-muted">Cliente</dt>
                  <dd className="text-right font-semibold text-admin-text">{detailsAppointment.clientName}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-admin-line/15 pb-3">
                  <dt className="text-xs text-admin-muted">Telefone</dt>
                  <dd className="text-right">
                    <a href={`tel:+${toWhatsappNumber(detailsAppointment.clientPhone)}`} className="font-semibold text-admin-accent underline-offset-2 hover:underline">
                      {formatStoredPhone(detailsAppointment.clientPhone)}
                    </a>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-admin-line/15 pb-3">
                  <dt className="text-xs text-admin-muted">Serviço</dt>
                  <dd className="text-right font-semibold text-admin-text">{detailsAppointment.serviceName}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-admin-line/15 pb-3">
                  <dt className="text-xs text-admin-muted">Valor</dt>
                  <dd className="text-right font-semibold text-admin-text">R$ {detailsAppointment.price.toFixed(2).replace('.', ',')}</dd>
                </div>
                {detailsAppointment.professionalName && (
                  <div className="flex items-start justify-between gap-4 border-b border-admin-line/15 pb-3">
                    <dt className="text-xs text-admin-muted">Profissional</dt>
                    <dd className="text-right font-semibold text-admin-text">{detailsAppointment.professionalName}</dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-xs text-admin-muted">Status</dt>
                  <dd className="text-right">
                    <Badge variant="outline" className="text-[10px]">
                      {detailsAppointment.status === 'active' ? 'Confirmado' : detailsAppointment.status === 'completed' ? 'Concluído' : 'Cancelado'}
                    </Badge>
                  </dd>
                </div>
              </dl>

              <div className="mt-6 grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-11 text-xs" asChild>
                  <a href={`tel:+${toWhatsappNumber(detailsAppointment.clientPhone)}`}>
                    <Phone className="mr-1.5 h-4 w-4" />
                    Ligar
                  </a>
                </Button>
                <Button className="h-11 text-xs" asChild>
                  <a href={`https://wa.me/${toWhatsappNumber(detailsAppointment.clientPhone)}?text=${detailsWhatsappText}`} target="_blank" rel="noreferrer">
                    <MessageSquare className="mr-1.5 h-4 w-4" />
                    WhatsApp
                  </a>
                </Button>
                {detailsAppointment.status === 'active' && (
                  <Button
                    variant="ghost"
                    className="col-span-2 h-11 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    onClick={() => handleCancel(detailsAppointment.id)}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Cancelar agendamento
                  </Button>
                )}
                <Button variant="ghost" className="col-span-2 h-11 text-xs" onClick={() => setDetailsId(null)}>
                  <UserRound className="mr-1.5 h-4 w-4" />
                  Fechar
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={cancelId !== null}
        onOpenChange={(value) => { if (!value) setCancelId(null); }}
        title="Cancelar este agendamento?"
        description="O horário volta a ficar disponível para novos clientes."
        confirmLabel="Cancelar agendamento"
        destructive
        onConfirm={confirmCancel}
      />
    </section>
  );
};
