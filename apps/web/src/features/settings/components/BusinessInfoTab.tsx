import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { TenantLogoField } from '@/shared/ui/TenantLogoField';
import { assetUrl } from '@/shared/lib/http';
import { digitsOnly } from '@/shared/lib/phone';
import { errorMessage } from '@/shared/lib/errors';
import type { Tenant } from '@/shared/types/domain';
import { useUpdateTenant } from '@/features/workspace/hooks/useWorkspace';
import { useLogoMutations } from '../hooks/useLogo';

export function BusinessInfoTab({ tenant, demoMode }: { tenant: Tenant; demoMode: boolean }) {
  const update = useUpdateTenant(tenant.id);
  const logo = useLogoMutations(tenant.id);
  const [name, setName] = useState(tenant.name);
  const [phone, setPhone] = useState(tenant.phone);
  const [bio, setBio] = useState(tenant.bio ?? '');

  useEffect(() => {
    setName(tenant.name);
    setPhone(tenant.phone);
    setBio(tenant.bio ?? '');
  }, [tenant]);

  const handleSave = async () => {
    try {
      await update.mutateAsync({ name, phone: digitsOnly(phone), bio });
      toast.success('Informações do negócio salvas!');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível salvar as informações.'));
    }
  };

  const handleSelectLogo = async (file: File) => {
    try {
      await logo.upload.mutateAsync(file);
      toast.success('Logo atualizada!');
    } catch (error) {
      toast.error(`Não foi possível enviar a logo: ${errorMessage(error)}`);
    }
  };

  const handleRemoveLogo = async () => {
    try {
      await logo.remove.mutateAsync();
      toast.success('Logo removida.');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível remover a logo. Tente novamente.'));
    }
  };

  const busy = logo.upload.isPending || logo.remove.isPending;

  return (
    <Card className="overflow-hidden rounded-2xl border-admin-line/15 bg-admin-panel">
      <CardHeader className="border-b border-admin-line/15 pb-4">
        <CardTitle className="font-display text-xl font-semibold">Configurações</CardTitle>
        <CardDescription className="mt-1 text-xs">
          Altere nome exibido, WhatsApp de contato, bio e logo do seu negócio.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="space-y-2">
          <Label htmlFor="biz-name" className="text-xs font-semibold">Nome do estabelecimento</Label>
          <Input id="biz-name" name="business-name" autoComplete="organization" className="h-11" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="biz-phone" className="text-xs font-semibold">WhatsApp para receber mensagens</Label>
          <Input id="biz-phone" name="business-phone" type="tel" inputMode="tel" autoComplete="tel" className="h-11" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="biz-bio" className="text-xs font-semibold">Descrição / bio</Label>
          <Input id="biz-bio" name="business-bio" autoComplete="off" className="h-11" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Ex: Cortes clássicos, manicure de alto padrão…" />
        </div>

        {!demoMode && (
          <TenantLogoField
            previewUrl={assetUrl(tenant.logoUrl)}
            onSelect={handleSelectLogo}
            onRemove={handleRemoveLogo}
            disabled={busy}
            busy={busy}
          />
        )}

        <Button onClick={() => void handleSave()} className="h-11 w-full font-semibold sm:w-auto" disabled={update.isPending}>
          <Settings className="mr-1.5 h-4 w-4" />
          Salvar informações
        </Button>
      </CardContent>
    </Card>
  );
}
