import { Link } from 'react-router-dom';
import {
  Crown,
  ExternalLink,
  LogOut,
  Moon,
  MoreVertical,
  Share2,
  Sun,
  UserRound,
} from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import type { AuthUser } from '@/features/auth/api/types';
import type { Tenant } from '@/shared/types/domain';
import { cn } from '@/shared/lib/utils';
import { isDemoTenantId } from '@/features/demo/demo';

type AdminHeaderProps = {
  tenants: Tenant[];
  currentTenant: Tenant;
  user: AuthUser | null;
  isMaster?: boolean;
  demoMode: boolean;
  subscriptionStatus: string;
  isBlockedSubscription: boolean;
  trialDaysRemaining: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSelectTenant: (id: string) => void;
  onLogout: () => void;
};

export const AdminHeader = ({
  tenants,
  currentTenant,
  user,
  isMaster = false,
  demoMode,
  subscriptionStatus,
  isBlockedSubscription,
  trialDaysRemaining,
  theme,
  onToggleTheme,
  onSelectTenant,
  onLogout,
}: AdminHeaderProps) => {
  const statusLabel = demoMode
    ? 'Demonstração fictícia'
    : subscriptionStatus === 'active'
      ? 'Assinatura ativa'
      : isBlockedSubscription
        ? 'Assinatura suspensa'
        : `Teste grátis · ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'dia' : 'dias'}`;

  const statusClass = demoMode || subscriptionStatus === 'active'
    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
    : isBlockedSubscription
      ? 'border-destructive/20 bg-destructive/10 text-red-700 dark:text-red-400'
      : trialDaysRemaining <= 2
        ? 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400'
        : 'border-admin-accent/40 bg-admin-accent/15 text-admin-accent';

  const statusDot = isBlockedSubscription && !demoMode ? 'bg-destructive' : 'bg-emerald-500';

  const statusBadge = (
    <Badge variant="outline" className={cn('shrink-0 gap-1.5 whitespace-nowrap py-1 text-[11px] font-semibold', statusClass)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', statusDot)} aria-hidden="true" />
      {statusLabel}
    </Badge>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-admin-line/15 bg-admin-bg/90 backdrop-blur">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 sm:flex-nowrap sm:gap-3 sm:py-0">
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="agendaresolvida — início">
          <img src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
          <span className="hidden font-display text-[15px] font-semibold tracking-tight text-admin-text sm:inline">
            agenda<span className="text-admin-accent">resolvida</span>
          </span>
        </Link>

        <div className="hidden h-5 w-px bg-admin-line/25 sm:block" />

        <Select
          value={currentTenant.id}
          onValueChange={onSelectTenant}
        >
          <SelectTrigger
            aria-label="Estabelecimento"
            className="h-10 min-w-0 flex-1 bg-admin-panel text-xs font-medium sm:h-9 sm:w-[220px] sm:flex-none"
          >
            <SelectValue placeholder="Selecione o negócio" />
          </SelectTrigger>
          <SelectContent>
            {tenants
              .filter((t) => demoMode ? isDemoTenantId(t.id) : !isDemoTenantId(t.id))
              .map((t) => (
                <SelectItem key={t.id} value={t.id} className="text-xs">
                  {t.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="hidden shrink-0 md:inline-flex">{statusBadge}</span>

          <Button
            size="icon"
            variant="ghost"
            onClick={onToggleTheme}
            className="hidden h-9 w-9 xl:inline-flex"
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          {user && (
            <span className="hidden items-center gap-1.5 px-1 text-xs font-medium text-admin-muted xl:inline-flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-admin-accent/15 text-[10px] font-semibold text-admin-accent">
                {user.name.charAt(0).toUpperCase()}
              </span>
              {user.name.split(' ')[0]}
            </span>
          )}

          <Button size="icon" variant="ghost" asChild className="hidden h-9 w-9 md:inline-flex lg:hidden">
            <Link
              to={`/${currentTenant.slug}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Ver agendamento"
              title="Ver agendamento"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>

          <Button size="sm" variant="ghost" asChild className="hidden h-9 text-xs lg:inline-flex">
            <Link to={`/${currentTenant.slug}`} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              Ver agendamento
            </Link>
          </Button>

          {!demoMode && isMaster && (
            <Button size="sm" variant="ghost" asChild className="hidden h-9 text-xs text-admin-accent xl:inline-flex">
              <Link to="/master">
                <Crown className="mr-1.5 h-3.5 w-3.5" />
                Painel Master
              </Link>
            </Button>
          )}

          {demoMode ? (
            <Button size="sm" variant="ghost" asChild className="hidden h-9 text-xs text-admin-muted xl:inline-flex">
              <Link to="/">Sair da demonstração</Link>
            </Button>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              onClick={onLogout}
              className="hidden h-9 w-9 text-admin-muted hover:text-destructive md:inline-flex"
              title="Sair da conta"
              aria-label="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="h-10 w-10 xl:hidden" aria-label="Abrir menu do painel" title="Mais ações">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <div className="px-2 py-2">
                <div className="md:hidden">{statusBadge}</div>
                {user && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-admin-muted">
                    <UserRound className="h-3.5 w-3.5" />
                    {user.name}
                  </p>
                )}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onToggleTheme}>
                {theme === 'dark' ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
                {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="md:hidden">
                <Link to={`/${currentTenant.slug}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Ver agendamento
                </Link>
              </DropdownMenuItem>
              {!demoMode && isMaster && (
                <DropdownMenuItem asChild>
                  <Link to="/master">
                    <Crown className="mr-2 h-4 w-4" />
                    Painel Master
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/">
                  <Share2 className="mr-2 h-4 w-4" />
                  {demoMode ? 'Sair da demonstração' : 'Voltar ao site'}
                </Link>
              </DropdownMenuItem>
              {!demoMode && (
                <DropdownMenuItem className="text-destructive focus:text-destructive md:hidden" onSelect={onLogout}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Sair da conta
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
};
