import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@/shared/lib/http';
import { publicApi } from '../api/publicApi';
import type { BookingInput } from '../api/types';
import { forgetBooking, listBookings } from '../lib/manageTokens';

export const publicKeys = {
  page: (slug: string) => ['public', slug, 'page'] as const,
  availability: (slug: string) => ['public', slug, 'availability'] as const,
  booking: (slug: string, token: string) => ['public', slug, 'booking', token] as const,
};

export function usePublicPage(slug: string | undefined) {
  return useQuery({
    queryKey: publicKeys.page(slug ?? ''),
    queryFn: () => publicApi.getPage(slug as string),
    enabled: Boolean(slug),
    retry: false,
  });
}

export function useAvailability(
  slug: string | undefined,
  params: { date?: string; serviceId?: string; professionalId?: string; enabled: boolean },
) {
  const { date, serviceId, professionalId, enabled } = params;
  return useQuery({
    queryKey: [...publicKeys.availability(slug ?? ''), date, serviceId, professionalId ?? ''],
    queryFn: () => publicApi.getAvailability(slug as string, { date: date as string, serviceId: serviceId as string, professionalId }),
    enabled: Boolean(slug && date && serviceId) && enabled,
    staleTime: 0,
    retry: false,
  });
}

/** Agendamentos ativos feitos neste aparelho, consultados pelo manageToken. */
export function useMyBookings(slug: string, enabled: boolean) {
  const stored = enabled ? listBookings(slug) : [];
  const results = useQueries({
    queries: stored.map(({ token }) => ({
      queryKey: publicKeys.booking(slug, token),
      queryFn: async () => {
        try {
          return await publicApi.lookup(token);
        } catch (error) {
          if (isApiError(error) && error.status === 404) forgetBooking(token);
          throw error;
        }
      },
      retry: false,
    })),
  });
  const items = results.flatMap((r, i) =>
    r.data && r.data.appointment.status === 'active' ? [{ token: stored[i].token, ...r.data }] : [],
  );
  return { items, isLoading: results.some((r) => r.isLoading), hasStored: stored.length > 0 };
}

export function usePublicBookingMutations(slug: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['public', slug] });
  return {
    book: useMutation({ mutationFn: (input: BookingInput) => publicApi.book(slug, input), onSettled: refresh }),
    cancel: useMutation({ mutationFn: (token: string) => publicApi.cancel(token), onSuccess: refresh }),
    reschedule: useMutation({
      mutationFn: (v: { token: string; date: string; time?: string }) => publicApi.reschedule(v.token, { date: v.date, time: v.time }),
      onSuccess: refresh,
    }),
  };
}
