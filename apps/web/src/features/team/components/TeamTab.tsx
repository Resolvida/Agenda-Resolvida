import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { cn } from '@/shared/lib/utils';
import { errorMessage } from '@/shared/lib/errors';
import type { Professional } from '@/shared/types/domain';
import type { AdminTheme } from '@/features/admin/hooks/useAdminTheme';
import { useProfessionalMutations, useProfessionals } from '../hooks/useProfessionals';

export function TeamTab({ tenantId, theme }: { tenantId: string; theme: AdminTheme }) {
  const { data: all = [] } = useProfessionals(tenantId);
  const professionals = all.filter((p) => p.active);
  const { create, remove } = useProfessionalMutations(tenantId);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Profissional');
  const [phone, setPhone] = useState('');
  const [toDelete, setToDelete] = useState<Professional | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await create.mutateAsync({ name: name.trim(), roleTitle: role.trim() || 'Atendente', phone: phone.replace(/\D/g, '') || undefined });
      setName('');
      setOpen(false);
      toast.success('Profissional adicionado à equipe!');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível adicionar o profissional.'));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await remove.mutateAsync(toDelete.id);
      toast.success('Profissional removido');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível remover o profissional. Tente novamente.'));
    } finally {
      setToDelete(null);
    }
  };

  return (
    <Card className="overflow-hidden rounded-2xl border-admin-line/15 bg-admin-panel">
      <CardHeader className="flex flex-col gap-3 border-b border-admin-line/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="font-display text-xl font-semibold">Profissionais</CardTitle>
          <CardDescription className="mt-1 text-xs">
            Gerencie quem atende no seu estabelecimento (barbeiros, manicures, instrutores).
          </CardDescription>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="h-10 text-xs sm:h-9">
              <Plus className="mr-1 h-4 w-4" />
              Adicionar profissional
            </Button>
          </DialogTrigger>
          <DialogContent data-theme={theme} className={cn('admin-shell max-w-md border-admin-line/15 bg-admin-panel text-admin-text', theme === 'dark' && 'dark')}>
            <DialogHeader>
              <DialogTitle className="font-display">Adicionar membro da equipe</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="mt-2 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-pro-name" className="text-xs font-semibold">Nome completo</Label>
                <Input id="new-pro-name" name="professional-name" autoComplete="off" placeholder="Ex: Carlos Oliveira, Camila Rocha…" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-pro-role" className="text-xs font-semibold">Cargo / especialidade</Label>
                <Input id="new-pro-role" name="professional-role" autoComplete="off" placeholder="Ex: Barbeiro sênior, nail designer, coach…" value={role} onChange={(e) => setRole(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-pro-phone" className="text-xs font-semibold">Telefone WhatsApp</Label>
                <Input id="new-pro-phone" name="professional-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-8888" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <Button type="submit" className="h-11 w-full font-semibold" disabled={create.isPending}>Cadastrar profissional</Button>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="space-y-3 p-3 sm:p-4">
        {professionals.length === 0 ? (
          <p className="py-8 text-center text-xs text-admin-muted">Nenhum profissional cadastrado.</p>
        ) : professionals.map((pro) => (
          <div key={pro.id} className="flex items-center justify-between gap-3 rounded-xl border border-admin-line/10 bg-admin-bg/60 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-admin-accent/10 font-display text-sm font-semibold text-admin-accent">
                {pro.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <h4 className="truncate font-display text-sm font-semibold">{pro.name}</h4>
                <p className="truncate text-xs text-admin-muted">{pro.roleTitle}</p>
                {pro.phone && <p className="truncate text-[11px] text-admin-muted">{pro.phone}</p>}
              </div>
            </div>

            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 shrink-0 text-rose-400 hover:bg-rose-500/10"
              aria-label={`Remover ${pro.name}`}
              onClick={() => setToDelete(pro)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </CardContent>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(value) => { if (!value) setToDelete(null); }}
        title={`Remover "${toDelete?.name ?? ''}" da equipe?`}
        description="Os agendamentos já feitos continuam no histórico."
        confirmLabel="Remover"
        destructive
        onConfirm={handleDelete}
      />
    </Card>
  );
}
