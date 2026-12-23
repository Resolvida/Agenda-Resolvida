import { http } from '@/shared/lib/http';
import { digitsOnly } from '@/shared/lib/phone';

export type BillingPlan = 'basic' | 'pro' | 'enterprise';
export type BillingMethod = 'CARD' | 'PIX';

export interface BillingPlanInfo {
  id: BillingPlan;
  name: string;
  description: string;
  priceCents: number;
  highlights: string[];
}

/** Cópia estática para landing/placeholder; a fonte da verdade é GET /billing/plans. */
export const BILLING_PLANS: BillingPlanInfo[] = [
  {
    id: 'basic',
    name: 'Básico / Solo',
    description: 'Para profissionais autônomos e agenda única.',
    priceCents: 2990,
    highlights: ['Agendamentos ilimitados', 'Link próprio personalizado', '1 profissional'],
  },
  {
    id: 'pro',
    name: 'Profissional / Salão',
    description: 'Para barbearias, estúdios e equipes pequenas.',
    priceCents: 5990,
    highlights: ['Tudo do Básico', 'Até 5 profissionais', 'Escolha de atendente'],
  },
  {
    id: 'enterprise',
    name: 'Academia & Turmas',
    description: 'Para academias, boxes e estúdios coletivos.',
    priceCents: 11990,
    highlights: ['Tudo do Profissional', 'Aulas com limite de vagas', 'Profissionais ilimitados'],
  },
];

export const TRIAL_DAYS = 5;

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(cents / 100);
}

export function maskTaxId(value: string): string {
  const digits = digitsOnly(value).slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function isValidCpf(value: string): boolean {
  if (value.length !== 11 || /^(\d)\1{10}$/.test(value)) return false;
  for (let size = 9; size < 11; size += 1) {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += Number(value[i]) * (size + 1 - i);
    let check = (sum * 10) % 11;
    if (check === 10) check = 0;
    if (check !== Number(value[size])) return false;
  }
  return true;
}

function isValidCnpj(value: string): boolean {
  if (value.length !== 14 || /^(\d)\1{13}$/.test(value)) return false;
  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const calc = (weights: number[]) => {
    const sum = weights.reduce((acc, weight, i) => acc + Number(value[i]) * weight, 0);
    const check = sum % 11;
    return check < 2 ? 0 : 11 - check;
  };
  return calc(weights1) === Number(value[12]) && calc(weights2) === Number(value[13]);
}

export function isValidTaxId(value: string): boolean {
  const digits = digitsOnly(value);
  return digits.length === 11 ? isValidCpf(digits) : digits.length === 14 && isValidCnpj(digits);
}

export interface CheckoutResult {
  url: string;
  checkoutId?: string;
  customerId?: string;
  plan?: BillingPlan;
  method?: BillingMethod;
}

export async function startCheckout(params: {
  tenantId: string;
  plan: BillingPlan;
  method: BillingMethod;
  taxId?: string;
}): Promise<CheckoutResult> {
  const data = await http.post<CheckoutResult>(`/tenants/${params.tenantId}/billing/checkout`, {
    plan: params.plan,
    method: params.method,
    taxId: params.taxId ? digitsOnly(params.taxId) : undefined,
  });
  if (!data?.url) throw new Error('O pagamento não retornou um link válido. Tente novamente.');
  return data;
}
