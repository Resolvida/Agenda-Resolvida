import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { errorMessage } from '@/shared/lib/errors';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useCurrentTenant } from '@/features/workspace/hooks/useWorkspace';
import { isBlocked } from '@/features/billing/lib/subscription';

const FullScreenLoader = () => (
  <div role="status" className="flex min-h-screen items-center justify-center bg-muted/25">
    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
    <span className="sr-only">Carregando…</span>
  </div>
);

const MessageCard = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <div className="min-h-screen flex items-center justify-center bg-background p-4">
    <Card className="w-full max-w-md border-border/70 shadow-sm">
      <CardHeader className="text-center">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  </div>
);

/** Exige sessão; senão envia ao login guardando a rota de retorno. */
export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
};

/** /admin: sessão + um negócio carregado; assinatura bloqueada (decidida pela API) vai para /planos. */
export const AdminGuard = ({ children }: { children: ReactNode }) => {
  const { isMaster } = useAuth();
  const { currentTenant, isLoading, error, refetch } = useCurrentTenant();

  return (
    <ProtectedRoute>
      {isLoading ? (
        <FullScreenLoader />
      ) : error ? (
        <MessageCard title="Não foi possível carregar sua agenda" description={errorMessage(error)}>
          <Button onClick={() => void refetch()}>Tentar novamente</Button>
          <Button variant="outline" asChild><Link to="/">Página inicial</Link></Button>
        </MessageCard>
      ) : !currentTenant ? (
        <MessageCard
          title={isMaster ? 'Nenhuma conta cadastrada ainda' : 'Sua conta ainda não tem uma agenda'}
          description={isMaster
            ? 'Quando alguém criar uma agenda, ela aparecerá aqui e no Painel Master.'
            : 'Crie seu negócio para começar o teste gratuito de cinco dias.'}
        >
          <Button asChild>
            <Link to={isMaster ? '/master' : '/onboarding'}>{isMaster ? 'Abrir Painel Master' : 'Criar minha agenda'}</Link>
          </Button>
        </MessageCard>
      ) : !isMaster && isBlocked(currentTenant) ? (
        <Navigate to="/planos" replace />
      ) : (
        children
      )}
    </ProtectedRoute>
  );
};

/** Rotas exclusivas do super admin da plataforma. */
export const MasterGuard = ({ children }: { children: ReactNode }) => {
  const { isMaster } = useAuth();
  return (
    <ProtectedRoute>{isMaster ? children : <Navigate to="/admin" replace />}</ProtectedRoute>
  );
};
