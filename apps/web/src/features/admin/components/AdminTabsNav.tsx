import { ADMIN_TABS, type AdminTab } from '@/features/admin/components/tabs';
import { cn } from '@/shared/lib/utils';

type AdminTabsNavProps = {
  value: AdminTab;
  onChange: (value: AdminTab) => void;
};

export const AdminTabsNav = ({ value, onChange }: AdminTabsNavProps) => (
  <nav
    aria-label="Navegação móvel do painel"
    className="fixed inset-x-0 bottom-0 z-40 border-t border-admin-line/15 bg-admin-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
  >
    <div className="mx-auto grid max-w-6xl grid-cols-5">
      {ADMIN_TABS.map(({ value: tabValue, short, icon: Icon }) => {
        const active = value === tabValue;
        return (
          <button
            key={tabValue}
            type="button"
            onClick={() => onChange(tabValue)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold transition-colors',
              active ? 'text-admin-accent' : 'text-admin-muted'
            )}
          >
            <span className={cn(
              'flex h-7 w-10 items-center justify-center rounded-lg transition-colors',
              active && 'bg-admin-accent/10'
            )}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            {short}
          </button>
        );
      })}
    </div>
  </nav>
);
