export type Plan = 'basic' | 'pro' | 'enterprise';
export type Method = 'CARD' | 'PIX';

/** Fonte unica de precos (centavos). */
export const PLANS: Record<Plan, { name: string; priceCents: number; highlights: string[] }> = {
  basic: { name: 'Básico', priceCents: 2990, highlights: ['Agenda online', 'Página de agendamento'] },
  pro: { name: 'Pro', priceCents: 5990, highlights: ['Tudo do Básico', 'Múltiplos profissionais', 'Relatórios'] },
  enterprise: { name: 'Enterprise', priceCents: 11990, highlights: ['Tudo do Pro', 'Suporte prioritário'] },
};
export const isPlan = (v: unknown): v is Plan => typeof v === 'string' && Object.hasOwn(PLANS, v);

/** Produto do gateway por plano/forma: ABACATEPAY_PRODUCT_<PLANO>_<METODO>. */
export const productId = (plan: Plan, method: Method): string | undefined =>
  process.env[`ABACATEPAY_PRODUCT_${plan.toUpperCase()}_${method}`]?.trim() || undefined;
