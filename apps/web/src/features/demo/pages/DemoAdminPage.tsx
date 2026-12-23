import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { AdminShell } from '@/features/admin/components/AdminShell';
import { useTenant } from '@/features/workspace/hooks/useWorkspace';
import { DEMO_SLUGS } from '../demo';

/** Painel demonstrativo: mesmo AdminShell, dados servidos pelo adapter em memória (nada vai à API). */
export default function DemoAdminPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const isDemo = Boolean(slug && DEMO_SLUGS.includes(slug));

  // O adapter é carregado sob demanda: ele resolve slug -> tenant e lista os demais.
  const demo = useQuery({
    queryKey: ['demo', 'tenants'],
    queryFn: async () => (await import('../adapter')).demoTenants(),
    enabled: isDemo,
    staleTime: Infinity,
  });
  const tenants = demo.data ?? [];
  const base = tenants.find((t) => t.slug === slug);
  const live = useTenant(base?.id);

  if (!isDemo) return <Navigate to="/" replace />;
  const tenant = live.data ?? base;
  if (!tenant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <AdminShell
      demoMode
      tenant={tenant}
      tenants={tenants}
      user={null}
      onSelectTenant={(id) => {
        const found = tenants.find((t) => t.id === id);
        if (found) navigate(`/demo/admin/${found.slug}`);
      }}
      onLogout={() => navigate('/')}
    />
  );
}
