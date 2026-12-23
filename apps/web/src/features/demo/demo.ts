/**
 * Detecção do modo demonstrativo (leve: entra no bundle principal; o adapter/mock-data carregam sob demanda).
 * Slugs e ids dos tenants fictícios usam o prefixo `demo-`, reservado na API.
 */
export const DEMO_SLUGS: readonly string[] = ['demo-nails', 'demo-barbearia', 'demo-academia', 'demo-salao', 'demo-pet'];

export const isDemoSlug = (slug: string): boolean => DEMO_SLUGS.includes(slug);
export const isDemoTenantId = (id: string): boolean => id.startsWith('demo-');

/** Rotas REST que o adapter atende (tenants/agendamentos fictícios). Token de gestão demo: `demo-appt-*`. */
export const isDemoPath = (path: string): boolean => {
  const seg = path.split('/').filter(Boolean);
  if (seg[0] === 'public' && seg[1] === 'booking') return (seg[2] ?? '').startsWith('demo-');
  if (seg[0] === 'public') return isDemoSlug(decodeURIComponent(seg[1] ?? ''));
  if (seg[0] === 'tenants') return isDemoTenantId(seg[1] ?? '');
  return false;
};
