import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { cn } from '@/shared/lib/utils';
import type { Professional, Service } from '@/shared/types/domain';
import type { Slot } from '../api/types';


interface TimeStepProps {
  service: Service;
  days: Date[];
  selectedDate?: Date;
  onSelectDate: (date: Date) => void;
  showCalendar: boolean;
  onToggleCalendar: () => void;
  openWeekdays: number[];
  isDayMode: boolean;
  professionals: Professional[];
  selectedProId: string;
  onSelectProfessional: (id: string) => void;
  slots: Slot[];
  dayRemaining: number | null;
  availabilityLoading: boolean;
  availabilityError: string | null;
  onRetryAvailability: () => void;
  selectedTime: string;
  onSelectTime: (time: string) => void;
  canContinue: boolean;
  onBack: () => void;
  onContinue: () => void;
}

const shortWeekday = (date: Date) => format(date, 'EEE', { locale: ptBR }).replace('.', '').slice(0, 3);
const shortMonth = (date: Date) => format(date, 'MMM', { locale: ptBR }).replace('.', '').slice(0, 3);

export function TimeStep({
  service,
  days,
  selectedDate,
  onSelectDate,
  showCalendar,
  onToggleCalendar,
  openWeekdays,
  isDayMode,
  professionals,
  selectedProId,
  onSelectProfessional,
  slots,
  dayRemaining,
  availabilityLoading,
  availabilityError,
  onRetryAvailability,
  selectedTime,
  onSelectTime,
  canContinue,
  onBack,
  onContinue,
}: TimeStepProps) {
  const isDateDisabled = (date: Date) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return date < startOfToday || !openWeekdays.includes(date.getDay());
  };

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Trocar serviço
      </button>

      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-ink">Passo 2</p>
      <h2 id="booking-step-title" tabIndex={-1} className="mt-1 text-lg font-semibold text-foreground outline-none">
        Escolha data e horário
      </h2>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span>{service.name}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3 w-3" />
          {service.durationMinutes} min
        </span>
      </p>

      {professionals.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <label htmlFor="professional-select" className="text-[11px] font-semibold text-foreground">
            Profissional
          </label>
          <Select value={selectedProId || 'any'} onValueChange={onSelectProfessional}>
            <SelectTrigger id="professional-select" className="h-11 text-xs">
              <SelectValue placeholder="Qualquer profissional disponível" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Qualquer profissional disponível</SelectItem>
              {professionals.map((professional) => (
                <SelectItem key={professional.id} value={professional.id}>
                  {professional.name} · {professional.roleTitle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Data</span>
          <button
            type="button"
            onClick={onToggleCalendar}
            aria-expanded={showCalendar}
            className="text-[11px] font-semibold text-primary-ink underline-offset-2 hover:underline"
          >
            {showCalendar ? 'Ver próximos dias' : 'Outra data'}
          </button>
        </div>

        {!showCalendar ? (
          <div className="mt-2 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Próximos dias disponíveis">
            {days.map((date) => {
              const isSelected = selectedDate ? format(date, 'yyyy-MM-dd') === format(selectedDate, 'yyyy-MM-dd') : false;
              return (
                <button
                  key={date.toISOString()}
                  type="button"
                  onClick={() => onSelectDate(date)}
                  aria-pressed={isSelected}
                  className={cn(
                    'min-w-[58px] flex-1 rounded-lg border px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/70 bg-card hover:border-border hover:bg-muted/40',
                  )}
                >
                  <span
                    className={cn(
                      'block text-[9px] font-bold uppercase tracking-wide',
                      isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground',
                    )}
                  >
                    {shortWeekday(date)}
                  </span>
                  <span className="mt-0.5 block text-base font-bold leading-none">{format(date, 'dd')}</span>
                  <span
                    className={cn(
                      'mt-0.5 block text-[9px] font-semibold uppercase',
                      isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground',
                    )}
                  >
                    {shortMonth(date)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-2 flex justify-center rounded-xl border border-border bg-card p-2">
            <Calendar
              mode="single"
              locale={ptBR}
              selected={selectedDate}
              onSelect={(date) => { if (date) onSelectDate(date); }}
              disabled={isDateDisabled}
              className="rounded-lg"
            />
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {isDayMode ? 'Disponibilidade do dia' : 'Horários disponíveis'}
          </span>
          {selectedDate && (
            <span className="text-[11px] capitalize text-muted-foreground">
              {format(selectedDate, "EEEE, dd/MM", { locale: ptBR })}
            </span>
          )}
        </div>

        {availabilityError ? (
          <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {availabilityError}
            </span>
            <Button type="button" size="sm" variant="ghost" className="h-8 shrink-0 text-xs" onClick={onRetryAvailability}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : availabilityLoading ? (
          <div className="mt-2 rounded-xl border border-dashed border-border/70 p-5 text-center text-xs text-muted-foreground">
            <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary align-[-2px]" />
            Consultando disponibilidade…
          </div>
        ) : isDayMode ? (
          <div className="mt-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-center text-xs text-muted-foreground">
            {!selectedDate ? (
              'Escolha uma data para ver as vagas do dia.'
            ) : dayRemaining === null ? (
              'Não foi possível consultar as vagas deste dia.'
            ) : dayRemaining > 0 ? (
              <>
                <span className="block font-bold text-primary-ink">
                  {dayRemaining} {dayRemaining === 1 ? 'vaga disponível' : 'vagas disponíveis'}
                </span>
                <span className="mt-1 block text-[11px]">Dia inteiro · sem horário fixo</span>
              </>
            ) : (
              'Este dia está lotado. Por favor, escolha outra data.'
            )}
          </div>
        ) : slots.length === 0 ? (
          <div className="mt-2 rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            {selectedDate
              ? 'Nenhum horário disponível para esta data. Escolha outro dia.'
              : 'Escolha uma data para ver os horários disponíveis.'}
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Horários disponíveis">
            {slots.map((slot) => {
              const isSelected = slot.time === selectedTime;
              return (
                <Button
                  key={slot.time}
                  type="button"
                  variant={isSelected ? 'default' : 'outline'}
                  onClick={() => onSelectTime(slot.time)}
                  aria-pressed={isSelected}
                  className={cn(
                    'h-11 min-w-0 flex-col gap-0 text-xs',
                    isSelected && 'font-semibold',
                  )}
                >
                  <span className="flex items-center gap-1">
                    {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                    {slot.time}
                  </span>
                </Button>
              );
            })}
          </div>
        )}
      </div>

      <Button
        type="button"
        className="mt-5 h-11 w-full gap-2 text-sm font-semibold"
        disabled={!canContinue}
        onClick={onContinue}
      >
        {canContinue ? 'Continuar' : isDayMode ? 'Escolha uma data com vagas' : 'Escolha um horário'}
        <ArrowRight className="h-4 w-4" />
      </Button>

      {selectedDate && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {service.name}
            {selectedProId ? ' · profissional selecionado' : ' · qualquer profissional'}
            {' · '}
            {format(selectedDate, 'dd/MM/yyyy')}
            {!isDayMode && selectedTime ? ` às ${selectedTime}` : ''}
          </span>
        </p>
      )}
    </div>
  );
}

export default TimeStep;
