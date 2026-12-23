import type { BusinessSettings, Professional, Service, Tenant } from '@/shared/types/domain';

export type PublicTenant = Pick<
  Tenant,
  'slug' | 'name' | 'segment' | 'phone' | 'logoUrl' | 'primaryColor' | 'siteStyle' | 'bio' | 'address'
> & { settings: Pick<BusinessSettings, 'bookingMode' | 'openWeekdays' | 'maxAdvanceDays' | 'minNoticeMinutes'> };

/** Página pública já no formato usado pelas telas (serviços/profissionais da API só trazem ativos). */
export interface PublicPage {
  tenant: PublicTenant;
  services: Service[];
  professionals: Professional[];
  canBook: boolean;
}

export interface Slot {
  time: string;
}

/** Disponibilidade calculada pela API: por horário (grade) ou por dia. */
export type Availability =
  | { mode: 'time'; slots: Slot[] }
  | { mode: 'day'; remaining: number };

export interface BookingInput {
  serviceId: string;
  professionalId?: string;
  name: string;
  phone: string;
  date: string;
  /** Omitido no modo "por dia". */
  time?: string;
}

/** Visão pública de um agendamento (sem telefone nem ids internos do cliente). */
export interface PublicAppointment {
  id: string;
  serviceName: string;
  professionalName: string | null;
  date: string;
  time: string;
  allDay: boolean;
  price: number;
  status: 'active' | 'completed' | 'cancelled' | 'no_show';
}

export interface BookingResult {
  manageToken: string;
  appointment: PublicAppointment;
}

export interface ManagedBooking {
  tenant: { name: string; slug: string; phone: string };
  appointment: PublicAppointment;
  canChange: boolean;
}
