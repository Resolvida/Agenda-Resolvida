import { CalendarDays, Clock3, Scissors, Settings2, Users } from 'lucide-react';

export type AdminTab = 'appointments' | 'services' | 'team' | 'hours' | 'settings';

export const ADMIN_TABS: { value: AdminTab; label: string; short: string; icon: typeof CalendarDays }[] = [
  { value: 'appointments', label: 'Agenda do Dia', short: 'Agenda', icon: CalendarDays },
  { value: 'services', label: 'Serviços & Preços', short: 'Serviços', icon: Scissors },
  { value: 'team', label: 'Profissionais', short: 'Equipe', icon: Users },
  { value: 'hours', label: 'Expediente', short: 'Horários', icon: Clock3 },
  { value: 'settings', label: 'Configurações', short: 'Config.', icon: Settings2 },
];
