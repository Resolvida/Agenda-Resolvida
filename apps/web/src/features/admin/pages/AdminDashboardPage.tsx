import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { errorMessage } from '@/shared/lib/errors';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useCurrentTenant } from '@/features/workspace/hooks/useWorkspace';
import { AdminShell } from '../components/AdminShell';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isMaster, logout } = useAuth();
  const { tenants, currentTenant, setCurrentTenantId } = useCurrentTenant();

  // Retorno do checkout: o webhook confirma a assinatura em instantes.
  useEffect(() => {
    if (searchParams.get('billing') !== 'return') return;
    toast.success('Pagamento enviado! Estamos confirmando sua assinatura.');
    searchParams.delete('billing');
    setSearchParams(searchParams, { replace: true });
  }, [searchParams, setSearchParams]);

  if (!currentTenant) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md p-6 text-center">
          <p className="mb-4 text-admin-muted">Nenhum estabelecimento encontrado.</p>
          <Button asChild><Link to="/onboarding">Criar Conta</Link></Button>
        </Card>
      </div>
    );
  }

  const handleLogout = async () => {
    try {
      await logout.mutateAsync();
      navigate('/login');
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível encerrar a sessão.'));
    }
  };

  return (
    <AdminShell
      tenant={currentTenant}
      tenants={tenants}
      user={user}
      isMaster={isMaster}
      onSelectTenant={setCurrentTenantId}
      onLogout={() => void handleLogout()}
    />
  );
}
