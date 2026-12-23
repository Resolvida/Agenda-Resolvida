/** Tipos de domínio compartilhados (camelCase, iguais aos DTOs da API). */
export type SegmentType = 'salon' | 'barbershop' | 'gym' | 'clinic' | 'services';
export type SiteStyle = 'clean' | 'warm' | 'bold';
export type BookingMode = 'time' | 'day';
export type PlanId = 'basic' | 'pro' | 'enterprise';
export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'past_due' | 'canceled';
export type AppointmentStatus = 'active' | 'completed' | 'cancelled' | 'no_show';

export interface BusinessSettings {
  openTime: string | null;
  closeTime: string | null;
  lunchStart: string | null;
  lunchEnd: string | null;
  slotIntervalMinutes: number;
  openWeekdays: number[]; // 0=Dom ... 6=Sáb
  bookingMode: BookingMode;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

export interface Service {
  id: string;
  tenantId?: string;
  name: string;
  description?: string | null;
  durationMinutes: number;
  price: number;
  capacity: number;
  active: boolean;
  sortOrder: number;
}

export interface Professional {
  id: string;
  tenantId?: string;
  name: string;
  roleTitle: string;
  active: boolean;
  phone?: string | null;
}

export interface Appointment {
  id: string;
  tenantId?: string;
  serviceId: string;
  serviceName: string;
  professionalId?: string | null;
  professionalName?: string | null;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
  allDay?: boolean;
  durationMinutes?: number;
  status: AppointmentStatus;
  price: number;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  createdAt?: string;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  segment: SegmentType;
  phone: string;
  email?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  siteStyle?: SiteStyle | null;
  bio?: string | null;
  address?: string | null;
  plan: PlanId;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  currentPeriodEnd?: string | null;
  billingMethod?: 'CARD' | 'PIX' | null;
  /** Calculado pela API (fonte da verdade do bloqueio). */
  accessAllowed?: boolean;
  settings: BusinessSettings;
  createdAt: string;
}

export interface MasterAccountRow {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
  ownerId: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
  plan: PlanId;
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  appointmentsCount: number;
}

export interface MasterUserRow {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  platformRole: 'user' | 'master';
  createdAt: string;
  lastSignInAt: string | null;
  tenantsCount: number;
}
