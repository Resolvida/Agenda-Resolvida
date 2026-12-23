import { ADMIN_TABS, type AdminTab } from '@/features/admin/components/tabs';
import { cn } from '@/shared/lib/utils';

type AdminSidebarProps = {
  value: AdminTab;
  onChange: (value: AdminTab) => void;
  tenantName: string;
  planLabel: string;
};

export const AdminSidebar = ({ value, onChange, tenantName, planLabel }: AdminSidebarProps) => (
  <aside className="hidden w-[196px] shrink-0 border-r border-admin-line/15 bg-admin-soft/40 p-4 sm:block">
    <p className="px-2 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-admin-muted">
      Gestão
    </p>
    <nav aria-label="Seções do painel" className="space-y-0.5">
      {ADMIN_TABS.map(({ value: tabValue, short, icon: Icon }) => {
        const active = value === tabValue;
        return (
          <button
            key={tabValue}
            type="button"
            onClick={() => onChange(tabValue)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs transition-colors',
              active
                ? 'bg-admin-panel font-semibold text-admin-text shadow-sm ring-1 ring-admin-line/10'
                : 'text-admin-muted hover:bg-admin-panel/60 hover:text-admin-text'
            )}
          >
            <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-admin-accent' : 'text-admin-muted')} aria-hidden="true" />
            <span className="truncate">{short === 'Config.' ? 'Configurações' : short}</span>
          </button>
        );
      })}
    </nav>

    <div className="mt-6 border-t border-admin-line/15 px-2 pt-4">
      <p className="truncate text-[11px] font-medium text-admin-text">{tenantName}</p>
      <p className="mt-0.5 text-[10px] text-admin-muted">{planLabel}</p>
    </div>
  </aside>
);
