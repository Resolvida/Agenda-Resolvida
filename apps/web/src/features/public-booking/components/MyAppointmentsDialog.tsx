import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { errorMessage } from '@/shared/lib/errors';
import { useMyBookings, usePublicBookingMutations } from '../hooks/usePublicBooking';
import { forgetBooking } from '../lib/manageTokens';
import type { PublicAppointment } from '../api/types';

export function MyAppointmentsDialog({ slug, isDayMode }: { slug: string; isDayMode: boolean }) {
  const [open, setOpen] = useState(false);
  const [toCancel, setToCancel] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');

  const { items, isLoading, hasStored } = useMyBookings(slug, open);
  const { cancel, reschedule } = usePublicBookingMutations(slug);

  const handleCancel = async () => {
    if (!toCancel) return;
    try {
      await cancel.mutateAsync(toCancel);
      forgetBooking(toCancel);
      toast.success('Agendamento cancelado');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível cancelar o agendamento.'));
    } finally {
      setToCancel(null);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduling || !newDate || (!isDayMode && !newTime)) {
      toast.error('Informe a nova data' + (isDayMode ? '.' : ' e o horário.'));
      return;
    }
    try {
      await reschedule.mutateAsync({ token: rescheduling, date: newDate, time: isDayMode ? undefined : newTime });
      toast.success('Agendamento reagendado');
      setRescheduling(null);
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível reagendar.'));
    }
  };

  const when = (a: PublicAppointment) => `${a.date} ${a.allDay ? '(dia inteiro)' : `às ${a.time}`}`;

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button className="text-xs text-muted-foreground hover:text-foreground underline">
            Já agendou por aqui? Consultar, cancelar ou reagendar
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Meus Agendamentos</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {items.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                {isLoading
                  ? 'Buscando…'
                  : hasStored
                    ? 'Nenhum agendamento ativo neste aparelho.'
                    : 'Os agendamentos feitos neste aparelho aparecem aqui.'}
              </p>
            ) : (
              <div className="space-y-2">
                {items.map(({ token, appointment, canChange }) => (
                  <div key={token} className="p-3 rounded-lg border border-border space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-foreground">{when(appointment)}</p>
                        <p className="text-muted-foreground">{appointment.serviceName}</p>
                        {!canChange && <p className="text-[11px] text-muted-foreground">Prazo para alterar encerrado.</p>}
                      </div>
                      {canChange && (
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setRescheduling(token); setNewDate(''); setNewTime(''); }}>
                            Reagendar
                          </Button>
                          <Button size="sm" variant="ghost" className="text-destructive h-8 text-xs" onClick={() => setToCancel(token)}>
                            Cancelar
                          </Button>
                        </div>
                      )}
                    </div>
                    {rescheduling === token && (
                      <div className="flex flex-wrap items-end gap-2 border-t border-border pt-2">
                        <Input aria-label="Nova data" type="date" className="h-9 w-40" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                        {!isDayMode && (
                          <Input aria-label="Novo horário" type="time" className="h-9 w-28" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
                        )}
                        <Button size="sm" className="h-9" disabled={reschedule.isPending} onClick={() => void handleReschedule()}>
                          Confirmar
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toCancel !== null}
        onOpenChange={(value) => { if (!value) setToCancel(null); }}
        title="Cancelar este horário?"
        description="O horário volta a ficar disponível para outros clientes."
        confirmLabel="Cancelar agendamento"
        destructive
        onConfirm={handleCancel}
      />
    </>
  );
}
