import { ArrowRight, Clock3, Dumbbell, Scissors, Sparkles, Users } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { formatBRL } from '@/features/billing/api/billing';
import { cn } from '@/shared/lib/utils';
import type { SegmentType, Service } from '@/shared/types/domain';

interface ServiceStepProps {
  services: Service[];
  selectedId: string;
  segment?: SegmentType;
  onSelect: (id: string) => void;
  onContinue: () => void;
}

export function ServiceStep({ services, selectedId, segment, onSelect, onContinue }: ServiceStepProps) {
  const ServiceIcon = segment === 'barbershop' ? Scissors : segment === 'gym' ? Dumbbell : Sparkles;

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-ink">Passo 1</p>
      <h2 id="booking-step-title" tabIndex={-1} className="mt-1 text-lg font-semibold text-foreground outline-none">
        Escolha o serviço
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Veja o que está disponível e selecione o que você deseja agendar.
      </p>

      {services.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
          Nenhum serviço ativo foi cadastrado por este estabelecimento.
        </div>
      ) : (
        <div className="mt-4 space-y-2" role="radiogroup" aria-label="Serviços disponíveis">
          {services.map((service) => {
            const isSelected = service.id === selectedId;

            return (
              <button
                key={service.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelect(service.id)}
                className={cn(
                  'w-full rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  isSelected
                    ? 'border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15'
                    : 'border-border/70 bg-card hover:border-border hover:bg-muted/40',
                )}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                        isSelected ? 'bg-primary/10 text-primary-ink' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <ServiceIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{service.name}</span>
                      {service.description && (
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {service.description}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold text-primary-ink">
                    {formatBRL(service.price * 100)}
                  </span>
                </span>

                <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[42px] text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    {service.durationMinutes} min
                  </span>
                  {service.capacity > 1 && (
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {service.capacity} vagas por horário
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Button
        type="button"
        className="mt-5 h-11 w-full gap-2 text-sm font-semibold"
        disabled={!selectedId}
        onClick={onContinue}
      >
        Ver horários disponíveis
        <ArrowRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export default ServiceStep;
