import { http } from '@/shared/lib/http';
import type { BusinessSettings, Professional, Service, Tenant } from '@/shared/types/domain';
import type { Availability, BookingInput, BookingResult, ManagedBooking, PublicAppointment, PublicPage } from './types';

/** GET /public/:slug. */
interface PublicPageDto {
  canBook: boolean;
  tenant: Pick<Tenant, 'slug' | 'name' | 'segment' | 'phone' | 'logoUrl' | 'primaryColor' | 'siteStyle' | 'bio' | 'address'>;
  booking: Pick<BusinessSettings, 'openWeekdays' | 'minNoticeMinutes' | 'maxAdvanceDays'> & { mode: BusinessSettings['bookingMode'] };
  services: Array<Omit<Service, 'active' | 'sortOrder'>>;
  professionals: Array<Pick<Professional, 'id' | 'name' | 'roleTitle'>>;
}

type AvailabilityDto =
  | { mode: 'time'; date: string; open: boolean; slots: string[] }
  | { mode: 'day'; date: string; open: boolean; remaining: number };

const base = (slug: string) => `/public/${encodeURIComponent(slug)}`;
const manage = (token: string) => `/public/booking/${encodeURIComponent(token)}`;

export const publicApi = {
  getPage: async (slug: string): Promise<PublicPage> => {
    const dto = await http.get<PublicPageDto>(base(slug));
    const { mode, ...rest } = dto.booking;
    return {
      canBook: dto.canBook,
      tenant: { ...dto.tenant, settings: { ...rest, bookingMode: mode } },
      services: dto.services.map((s, sortOrder) => ({ ...s, active: true, sortOrder })),
      professionals: dto.professionals.map((p) => ({ ...p, active: true })),
    };
  },
  getAvailability: async (slug: string, q: { date: string; serviceId: string; professionalId?: string }): Promise<Availability> => {
    const dto = await http.get<AvailabilityDto>(`${base(slug)}/availability`, q);
    return dto.mode === 'day' ? { mode: 'day', remaining: dto.remaining } : { mode: 'time', slots: dto.slots.map((time) => ({ time })) };
  },
  book: (slug: string, input: BookingInput) => http.post<BookingResult>(`${base(slug)}/booking`, input),
  lookup: (token: string) => http.get<ManagedBooking>(manage(token)),
  cancel: (token: string) => http.post<PublicAppointment>(`${manage(token)}/cancel`, {}),
  reschedule: (token: string, input: { date: string; time?: string }) =>
    http.post<PublicAppointment>(`${manage(token)}/reschedule`, input),
};
