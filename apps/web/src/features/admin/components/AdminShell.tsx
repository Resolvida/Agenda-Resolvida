import { useState } from 'react';
import { Scissors, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent } from '@/shared/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { brand } from '@/shared/config/brand';
import type { Tenant } from '@/shared/types/domain';
import type { AuthUser } from '@/features/auth/api/types';
import { BillingBanner } from '@/features/billing/components/BillingBanner';
import { isBlocked, trialDaysRemaining } from '@/features/billing/lib/subscription';
import { AppointmentsTab } from '@/features/appointments/components/AppointmentsTab';
import { ServicesTab } from '@/features/services/components/ServicesTab';
import { TeamTab } from '@/features/team/components/TeamTab';
import { HoursTab } from '@/features/settings/components/HoursTab';
import { BusinessInfoTab } from '@/features/settings/components/BusinessInfoTab';
import { useAdminTheme } from '../hooks/useAdminTheme';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';
import { AdminTabsNav } from './AdminTabsNav';
import { BookingLinkBanner } from './BookingLinkBanner';
import type { AdminTab } from './tabs';

interface AdminShellProps {
  tenant: Tenant;
  tenants: Tenant[];
  user: AuthUser | null;
  isMaster?: boolean;
  demoMode?: boolean;
  onSelectTenant: (id: string) => void;
  onLogout: () => void;
}

/** Casca do painel: cabeçalho, abas e banner de assinatura. Cada aba busca seus próprios dados. */
export function AdminShell({ tenant, tenants, user, isMaster = false, demoMode = false, onSelectTenant, onLogout }: AdminShellProps) {
  const { theme, toggleTheme } = useAdminTheme();
  const [tab, setTab] = useState<AdminTab>('appointments');
  const [copied, setCopied] = useState(false);

  const clientBookingUrl = `${window.location.origin}/${tenant.slug}`;
  const blocked = !demoMode && isBlocked(tenant);
  const planLabel = demoMode
    ? 'Demonstração fictícia'
    : tenant.subscriptionStatus === 'active' ? 'Assinatura ativa' : blocked ? 'Assinatura suspensa' : 'Teste grátis';

  const copyLink = () => {
    void navigator.clipboard.writeText(clientBookingUrl);
    setCopied(true);
    toast.success('Link do cliente copiado!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={cn('admin-shell min-h-screen bg-admin-bg pb-24 text-admin-text sm:pb-16', theme === 'dark' && 'dark')}
      data-theme={theme}
    >
      <AdminHeader
        tenants={tenants}
        currentTenant={tenant}
        user={user}
        isMaster={isMaster}
        demoMode={demoMode}
        subscriptionStatus={tenant.subscriptionStatus}
        isBlockedSubscription={blocked}
        trialDaysRemaining={trialDaysRemaining(tenant)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelectTenant={onSelectTenant}
        onLogout={onLogout}
      />

      <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:py-6">
        <h1 className="sr-only">Painel de {tenant.name}</h1>
        <BillingBanner tenant={tenant} demoMode={demoMode} />
        <BookingLinkBanner url={clientBookingUrl} copied={copied} onCopy={copyLink} />

        <div className="overflow-hidden rounded-2xl border border-admin-line/15 bg-admin-panel">
          <Tabs value={tab} onValueChange={(value) => setTab(value as AdminTab)}>
            <div className="grid sm:grid-cols-[196px_1fr]">
              <AdminSidebar value={tab} onChange={setTab} tenantName={tenant.name} planLabel={planLabel} />

              <div className="min-w-0 p-3 sm:p-4">
                <TabsContent value="appointments" className="mt-0">
                  <AppointmentsTab tenant={tenant} theme={theme} onCopyLink={copyLink} />
                </TabsContent>
                <TabsContent value="services" className="mt-0">
                  <ServicesTab tenantId={tenant.id} theme={theme} />
                </TabsContent>
                <TabsContent value="team" className="mt-0">
                  <TeamTab tenantId={tenant.id} theme={theme} />
                </TabsContent>
                <TabsContent value="hours" className="mt-0">
                  <HoursTab tenant={tenant} />
                </TabsContent>
                <TabsContent value="settings" className="mt-0">
                  <BusinessInfoTab tenant={tenant} demoMode={demoMode} />
                </TabsContent>
              </div>
            </div>
            <AdminTabsNav value={tab} onChange={setTab} />
          </Tabs>
        </div>

        <p className="flex items-center justify-center gap-1.5 pb-2 text-center text-[11px] text-admin-muted">
          <Scissors className="h-3 w-3" aria-hidden="true" />
          <Users className="h-3 w-3" aria-hidden="true" />
          {brand.wordmark} · {brand.tagline}
        </p>
      </main>
    </div>
  );
}
