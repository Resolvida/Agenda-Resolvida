import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { cn } from '@/shared/lib/utils';
import { errorMessage } from '@/shared/lib/errors';
import type { Service } from '@/shared/types/domain';
import type { AdminTheme } from '@/features/admin/hooks/useAdminTheme';
import { useServiceMutations, useServices } from '../hooks/useServices';
import { ServiceDurationField } from './ServiceDurationField';

export function ServicesTab({ tenantId, theme }: { tenantId: string; theme: AdminTheme }) {
  const { data: allServices = [] } = useServices(tenantId);
  const services = allServices.filter((s) => s.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const { create, update, remove } = useServiceMutations(tenantId);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState(60);
  const [duration, setDuration] = useState(40);
  const [capacity, setCapacity] = useState(1);
  const [toDelete, setToDelete] = useState<Service | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await create.mutateAsync({
        name: name.trim(),
        price: Number(price) || 0,
        durationMinutes: Number(duration) || 30,
        capacity: Number(capacity) || 1,
        active: true,
      });
      setName('');
      setOpen(false);
      toast.success('Serviço cadastrado com sucesso!');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível cadastrar o serviço.'));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await remove.mutateAsync(toDelete.id);
      toast.success('Serviço removido (com histórico, fica arquivado)');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível remover o serviço. Tente novamente.'));
    } finally {
      setToDelete(null);
    }
  };

  return (
    <Card className="overflow-hidden rounded-2xl border-admin-line/15 bg-admin-panel">
      <CardHeader className="flex flex-col gap-3 border-b border-admin-line/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="font-display text-xl font-semibold">Serviços e preços</CardTitle>
          <CardDescription className="mt-1 text-xs">
            Defina duração, valor e capacidade (individual ou turma).
          </CardDescription>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="h-10 text-xs sm:h-9">
              <Plus className="mr-1 h-4 w-4" />
              Novo serviço
            </Button>
          </DialogTrigger>
          <DialogContent data-theme={theme} className={cn('admin-shell max-w-md border-admin-line/15 bg-admin-panel text-admin-text', theme === 'dark' && 'dark')}>
            <DialogHeader>
              <DialogTitle className="font-display">Adicionar novo serviço / aula</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="mt-2 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-service-name" className="text-xs font-semibold">Nome do serviço</Label>
                <Input
                  id="new-service-name"
                  name="service-name"
                  autoComplete="off"
                  placeholder="Ex: Corte masculino, aplicação gel, spinning…"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="new-service-price" className="text-xs">Preço (R$)</Label>
                  <Input id="new-service-price" name="service-price" type="number" inputMode="decimal" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-service-duration" className="text-xs">Duração (min)</Label>
                  <Input id="new-service-duration" name="service-duration" type="number" inputMode="numeric" min={5} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="new-service-capacity" className="text-xs">Vagas / slot</Label>
                  <Input id="new-service-capacity" name="service-capacity" type="number" inputMode="numeric" min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
                </div>
              </div>

              <p className="text-[11px] text-admin-muted">
                * Use vagas = 1 para atendimentos individuais (manicures, barbearias). Use vagas &gt; 1 para turmas (academias, estúdios).
              </p>

              <Button type="submit" className="h-11 w-full font-semibold" disabled={create.isPending}>Salvar serviço</Button>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-3 p-3 sm:p-4">
        {services.length === 0 ? (
          <p className="py-8 text-center text-xs text-admin-muted">Nenhum serviço cadastrado.</p>
        ) : services.map((srv) => (
          <div key={srv.id} className="flex items-start justify-between gap-3 rounded-xl border border-admin-line/10 bg-admin-bg/60 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-display text-sm font-semibold">{srv.name}</h4>
                {srv.capacity > 1 && (
                  <Badge variant="secondary" className="bg-admin-accent/10 text-[10px] text-admin-accent">
                    {srv.capacity} vagas / turma
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-admin-muted">
                Preço: <span className="font-semibold text-admin-text">R$ {srv.price.toFixed(2).replace('.', ',')}</span>
              </p>
              <ServiceDurationField
                serviceId={srv.id}
                minutes={srv.durationMinutes}
                onSave={async (id, minutes) => { await update.mutateAsync({ id, patch: { durationMinutes: minutes } }); }}
              />
            </div>

            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 shrink-0 text-rose-400 hover:bg-rose-500/10"
              aria-label={`Excluir ${srv.name}`}
              onClick={() => setToDelete(srv)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </CardContent>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(value) => { if (!value) setToDelete(null); }}
        title={`Excluir "${toDelete?.name ?? ''}"?`}
        description="Se houver agendamentos vinculados, o serviço será apenas desativado e o histórico é preservado."
        confirmLabel="Excluir serviço"
        destructive
        onConfirm={handleDelete}
      />
    </Card>
  );
}
