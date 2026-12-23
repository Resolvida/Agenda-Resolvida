import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { errorMessage } from '@/shared/lib/errors';
import type { Tenant } from '@/shared/types/domain';
import { useUpdateSettings } from '@/features/workspace/hooks/useWorkspace';

const DAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

export function HoursTab({ tenant }: { tenant: Tenant }) {
  const s = tenant.settings;
  const update = useUpdateSettings(tenant.id);
  const [bookingMode, setBookingMode] = useState(s.bookingMode);
  const [openTime, setOpenTime] = useState(s.openTime ?? '');
  const [closeTime, setCloseTime] = useState(s.closeTime ?? '');
  const [lunchStart, setLunchStart] = useState(s.lunchStart ?? '');
  const [lunchEnd, setLunchEnd] = useState(s.lunchEnd ?? '');
  const [openWeekdays, setOpenWeekdays] = useState(s.openWeekdays);

  // Mantém o formulário em sincronia quando o negócio é recarregado/trocado.
  useEffect(() => {
    setBookingMode(s.bookingMode);
    setOpenTime(s.openTime ?? '');
    setCloseTime(s.closeTime ?? '');
    setLunchStart(s.lunchStart ?? '');
    setLunchEnd(s.lunchEnd ?? '');
    setOpenWeekdays(s.openWeekdays);
  }, [s]);

  const handleSave = async () => {
    try {
      await update.mutateAsync({
        bookingMode,
        openTime: openTime || null,
        closeTime: closeTime || null,
        lunchStart: lunchStart || null,
        lunchEnd: lunchEnd || null,
        openWeekdays,
      });
      toast.success('Configurações da agenda atualizadas!');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível salvar os horários.'));
    }
  };

  const modeButton = (mode: 'time' | 'day', title: string, text: string) => (
    <button
      type="button"
      aria-pressed={bookingMode === mode}
      onClick={() => setBookingMode(mode)}
      className={`flex min-h-[76px] flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
        bookingMode === mode
          ? 'border-admin-accent bg-admin-accent/10 ring-1 ring-admin-accent/40'
          : 'border-admin-line/15 bg-admin-bg hover:border-admin-accent/50'
      }`}
    >
      <span className="font-display text-xs font-bold">{title}</span>
      <span className="text-[11px] text-admin-muted">{text}</span>
    </button>
  );

  return (
    <Card className="overflow-hidden rounded-2xl border-admin-line/15 bg-admin-panel">
      <CardHeader className="border-b border-admin-line/15 pb-4">
        <CardTitle className="font-display text-xl font-semibold">Modo da agenda e expediente</CardTitle>
        <CardDescription className="mt-1 text-xs">
          Escolha como seus clientes agendam e defina os dias disponíveis. O padrão é por horário.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 p-4 sm:p-5">
        <div className="space-y-2">
          <Label className="text-xs font-semibold">Como seus clientes agendam?</Label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {modeButton('time', 'Por horário', 'Cliente escolhe data e horário na grade.')}
            {modeButton('day', 'Por dia', 'Cliente escolhe só a data; cada serviço tem vagas por dia.')}
          </div>
          {bookingMode === 'day' && (
            <p className="rounded-lg bg-admin-accent/10 p-2.5 text-[11px] text-admin-accent">
              No modo por dia não há grade de horários, almoço ou agendamentos que atravessam dias.
            </p>
          )}
        </div>

        <div className={`grid grid-cols-2 gap-3 sm:grid-cols-4 ${bookingMode === 'day' ? 'hidden' : ''}`}>
          <div className="space-y-1">
            <Label htmlFor="open-time" className="text-xs">Início do expediente</Label>
            <Input id="open-time" type="time" className="h-10 bg-admin-bg" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="close-time" className="text-xs">Fim do expediente</Label>
            <Input id="close-time" type="time" className="h-10 bg-admin-bg" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lunch-start" className="text-xs">Almoço início</Label>
            <Input id="lunch-start" type="time" className="h-10 bg-admin-bg" value={lunchStart} onChange={(e) => setLunchStart(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lunch-end" className="text-xs">Almoço fim</Label>
            <Input id="lunch-end" type="time" className="h-10 bg-admin-bg" value={lunchEnd} onChange={(e) => setLunchEnd(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-admin-muted">Dias de atendimento</Label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => {
              const on = openWeekdays.includes(d.id);
              return (
                <Button
                  key={d.id}
                  type="button"
                  size="sm"
                  variant={on ? 'default' : 'outline'}
                  className="h-10 w-11 px-0 text-xs"
                  aria-pressed={on}
                  onClick={() => setOpenWeekdays((prev) => (prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id].sort()))}
                >
                  {d.label}
                </Button>
              );
            })}
          </div>
        </div>

        <Button onClick={() => void handleSave()} className="h-11 font-semibold" disabled={update.isPending}>
          <Clock className="mr-1.5 h-4 w-4" />
          Salvar alterações da agenda
        </Button>
      </CardContent>
    </Card>
  );
}
