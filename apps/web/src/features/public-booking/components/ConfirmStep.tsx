import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, Clock3, LockKeyhole, MessageSquare, UserRound } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { formatBRL } from '@/features/billing/api/billing';
import { isValidPhone } from '@/shared/lib/phone';
import type { Service } from '@/shared/types/domain';

interface ConfirmStepProps {
  tenantName: string;
  service: Service;
  selectedDate: Date;
  selectedTime: string;
  isDayMode: boolean;
  professionalName?: string;
  clientName: string;
  clientPhone: string;
  nameError: string | null;
  phoneError: string | null;
  submitting: boolean;
  canBook: boolean;
  onNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}

export function ConfirmStep({
  tenantName,
  service,
  selectedDate,
  selectedTime,
  isDayMode,
  professionalName,
  clientName,
  clientPhone,
  nameError,
  phoneError,
  submitting,
  canBook,
  onNameChange,
  onPhoneChange,
  onBack,
  onConfirm,
}: ConfirmStepProps) {
  const formattedDate = format(selectedDate, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR });

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Alterar data ou horário
      </button>

      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-ink">Passo 3</p>
      <h2 id="booking-step-title" tabIndex={-1} className="mt-1 text-lg font-semibold text-foreground outline-none">
        Confirme seu agendamento
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Confira os detalhes e informe apenas seu nome e telefone.
      </p>

      <dl className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-muted/20 text-xs">
        <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
          <dt className="text-muted-foreground">Estabelecimento</dt>
          <dd className="max-w-[60%] text-right font-semibold text-foreground">{tenantName}</dd>
        </div>
        <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
          <dt className="text-muted-foreground">Serviço</dt>
          <dd className="max-w-[60%] text-right font-semibold text-foreground">{service.name}</dd>
        </div>
        <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
          <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" />
            Duração
          </dt>
          <dd className="font-semibold text-foreground">{service.durationMinutes} min</dd>
        </div>
        {professionalName && (
          <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
            <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
              <UserRound className="h-3.5 w-3.5" />
              Profissional
            </dt>
            <dd className="max-w-[60%] text-right font-semibold text-foreground">{professionalName}</dd>
          </div>
        )}
        <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
          <dt className="text-muted-foreground">Data e horário</dt>
          <dd className="max-w-[60%] text-right font-semibold capitalize text-foreground">
            {formattedDate}
            {isDayMode ? ' · dia inteiro' : ` às ${selectedTime}`}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 px-3.5 py-3">
          <dt className="font-semibold text-foreground">Preço do serviço</dt>
          <dd className="text-base font-semibold text-primary-ink">{formatBRL(service.price * 100)}</dd>
        </div>
      </dl>

      <div className="mt-5 space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Seus dados</p>

        <div className="space-y-1.5">
          <Label htmlFor="client-name" className="text-xs">Nome completo</Label>
          <Input
            id="client-name"
            autoComplete="name"
            placeholder="Ex: João da Silva"
            value={clientName}
            onChange={(event) => onNameChange(event.target.value)}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'client-name-error' : undefined}
            className="h-11"
          />
          {nameError && (
            <p id="client-name-error" role="alert" className="text-[11px] font-medium text-destructive">
              {nameError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-phone" className="text-xs">Telefone com DDD</Label>
          <Input
            id="client-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(00) 00000-0000"
            value={clientPhone}
            onChange={(event) => onPhoneChange(event.target.value)}
            aria-invalid={Boolean(phoneError)}
            aria-describedby={phoneError ? 'client-phone-error' : 'client-phone-hint'}
            className="h-11"
          />
          {phoneError ? (
            <p id="client-phone-error" role="alert" className="text-[11px] font-medium text-destructive">
              {phoneError}
            </p>
          ) : (
            <p id="client-phone-hint" className="text-[11px] text-muted-foreground">
              Usaremos este número para confirmar seu agendamento no WhatsApp.
            </p>
          )}
        </div>

        {clientName.trim() && isValidPhone(clientPhone) && (
          <p className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
            Agendando como <strong className="text-foreground">{clientName.trim()}</strong> ·{' '}
            <strong className="text-foreground">{clientPhone}</strong>
          </p>
        )}
      </div>

      <Button
        type="button"
        className="mt-5 h-11 w-full gap-2 text-sm font-semibold"
        disabled={submitting || !canBook}
        onClick={onConfirm}
      >
        {submitting ? (
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground"
            aria-hidden="true"
          />
        ) : (
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
        )}
        <span aria-live="polite">{submitting ? 'Confirmando agendamento…' : 'Confirmar agendamento'}</span>
      </Button>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
        Sem login, e-mail ou senha.
      </p>
    </div>
  );
}

export default ConfirmStep;
