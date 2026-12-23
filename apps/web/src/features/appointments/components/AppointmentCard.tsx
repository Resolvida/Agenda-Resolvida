import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MessageSquare, Phone, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { formatStoredPhone, toWhatsappNumber } from '@/shared/lib/phone';
import type { Appointment } from '@/shared/types/domain';
import { cn } from '@/shared/lib/utils';

type AppointmentCardProps = {
  appointment: Appointment;
  tenantName: string;
  onDetails: () => void;
  onCancel: () => void;
};

const statusStyles: Record<Appointment['status'], string> = {
  active: 'text-emerald-700 dark:text-emerald-400',
  completed: 'text-admin-muted',
  cancelled: 'text-rose-600 dark:text-rose-400',
  no_show: 'text-amber-600 dark:text-amber-400',
};

const statusDotStyles: Record<Appointment['status'], string> = {
  active: 'bg-emerald-500',
  completed: 'bg-admin-muted/60',
  cancelled: 'bg-rose-500',
  no_show: 'bg-amber-500',
};

const statusLabel: Record<Appointment['status'], string> = {
  active: 'Confirmado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  no_show: 'Não compareceu',
};

export const AppointmentCard = ({ appointment, tenantName, onDetails, onCancel }: AppointmentCardProps) => {
  const isDayAppointment = appointment.time === '00:00';
  const date = parseISO(appointment.date);
  const scheduleText = isDayAppointment
    ? `no dia ${format(date, 'dd/MM/yyyy')} (dia inteiro)`
    : `no dia ${format(date, "dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}`;
  const whatsappText = encodeURIComponent(
    `Olá, ${appointment.clientName}! Confirmando seu agendamento ${scheduleText} para ${appointment.serviceName} aqui na ${tenantName}. Te esperamos!`
  );
  const whatsappHref = `https://wa.me/${toWhatsappNumber(appointment.clientPhone)}?text=${whatsappText}`;

  return (
    <article
      className={cn(
        'flex items-center gap-3 rounded-xl border border-admin-line/15 bg-admin-panel px-3 py-2.5 transition-colors hover:border-admin-accent/30',
        appointment.status === 'cancelled' && 'opacity-60',
      )}
    >
      <button
        type="button"
        onClick={onDetails}
        className="w-11 shrink-0 text-left"
        aria-label={`Ver detalhes do agendamento das ${appointment.time}`}
      >
        {isDayAppointment ? (
          <span className="block text-[11px] font-semibold leading-tight text-admin-text">Dia inteiro</span>
        ) : (
          <span className="block font-display text-[13px] font-semibold leading-none text-admin-text tabular-nums">
            {appointment.time}
          </span>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onDetails}
          className="block w-full truncate text-left text-[13px] font-medium text-admin-text hover:underline"
        >
          {appointment.clientName}
        </button>
        <span className="block truncate text-[11px] text-admin-muted">
          {appointment.serviceName}
          {appointment.professionalName ? ` · ${appointment.professionalName}` : ''}
          {` · R$ ${appointment.price.toFixed(2).replace('.', ',')}`}
        </span>
        <a
          href={`tel:+${toWhatsappNumber(appointment.clientPhone)}`}
          className="mt-0.5 inline-flex min-h-6 items-center gap-1 text-[11px] text-admin-accent underline-offset-2 hover:underline"
        >
          <Phone className="h-3 w-3" aria-hidden="true" />
          {formatStoredPhone(appointment.clientPhone)}
        </a>
      </div>

      <span
        className={cn(
          'hidden shrink-0 items-center gap-1.5 text-[10px] font-medium sm:inline-flex',
          statusStyles[appointment.status],
        )}
      >
        <span className={cn('h-1.5 w-1.5 rounded-full', statusDotStyles[appointment.status])} aria-hidden="true" />
        {statusLabel[appointment.status]}
      </span>

      <div className="flex shrink-0 items-center gap-0.5">
        <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400" asChild>
          <a href={whatsappHref} target="_blank" rel="noreferrer" aria-label={`Enviar WhatsApp para ${appointment.clientName}`}>
            <MessageSquare className="h-4 w-4" />
          </a>
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onDetails} aria-label="Ver detalhes">
          <UserRound className="h-4 w-4" />
        </Button>
        {appointment.status === 'active' && (
          <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400" onClick={onCancel} aria-label="Cancelar agendamento">
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </article>
  );
};
