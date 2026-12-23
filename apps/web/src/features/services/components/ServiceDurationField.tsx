import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

type ServiceDurationFieldProps = {
  serviceId: string;
  minutes: number;
  onSave: (serviceId: string, minutes: number) => Promise<void>;
};

export const ServiceDurationField = ({ serviceId, minutes, onSave }: ServiceDurationFieldProps) => {
  const [draft, setDraft] = useState(String(minutes));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(String(minutes));
  }, [minutes]);

  const save = async () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 720) {
      toast.error('A duração deve estar entre 5 e 720 minutos.');
      return;
    }
    if (parsed === minutes) return;

    setSaving(true);
    try {
      await onSave(serviceId, parsed);
      toast.success('Duração atualizada! A grade de horários foi recalculada.');
    } catch (error) {
      console.error('Unable to update service duration:', error);
      setDraft(String(minutes));
      toast.error('Não foi possível atualizar a duração. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <Label htmlFor={`duration-${serviceId}`} className="text-[11px] font-normal text-admin-muted">
        Duração (min)
      </Label>
      <Input
        id={`duration-${serviceId}`}
        type="number"
        min={5}
        max={720}
        step={5}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void save();
        }}
        className="h-9 w-[80px] bg-admin-bg text-xs"
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-9 px-2 text-[11px]"
        onClick={() => void save()}
        disabled={saving || Number(draft) === minutes}
      >
        {saving ? 'Salvando…' : 'Salvar'}
      </Button>
    </div>
  );
};
