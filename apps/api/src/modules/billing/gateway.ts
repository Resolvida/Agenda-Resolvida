import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors.js';

export interface GatewaySubscription {
  id: string; trialEndsAt?: string | null; currentPeriodEnd?: string | null; status?: string;
}

/** Fronteira com o provedor de pagamento (trocavel; ha implementacao fake para testes). */
export interface PaymentGateway {
  createCustomer(i: { email: string; name?: string; cellphone?: string; taxId?: string }): Promise<{ id: string }>;
  createSubscription(i: {
    productId: string; customerId: string; externalId: string; method: 'CARD' | 'PIX';
    completionUrl: string; returnUrl: string; metadata: Record<string, string>;
  }): Promise<{ id: string; url: string }>;
  getSubscription(id: string): Promise<GatewaySubscription | null>;
  cancelSubscription(id: string): Promise<void>;
}

const billingDisabled = () => new AppError(503, 'BILLING_DISABLED', 'Cobrança indisponível: gateway de pagamento não configurado');
const gatewayError = (msg: string) => new AppError(502, 'GATEWAY_ERROR', msg);

export function abacatePayGateway(apiKey: string, baseUrl = process.env.ABACATEPAY_API_URL || 'https://api.abacatepay.com/v2'): PaymentGateway {
  async function call<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method, signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
    } catch {
      throw gatewayError('Gateway de pagamento indisponível');
    }
    const env_ = (await res.json().catch(() => null)) as { data?: T; success?: boolean } | null;
    if (!res.ok || env_?.success !== true) throw gatewayError(`Falha no gateway de pagamento (${res.status})`);
    return env_.data as T;
  }
  return {
    createCustomer: (i) => call('/customers/create', 'POST', i),
    async createSubscription(i) {
      const s = await call<{ id?: string; url?: string }>('/subscriptions/create', 'POST', {
        items: [{ id: i.productId, quantity: 1 }], customerId: i.customerId, externalId: i.externalId,
        completionUrl: i.completionUrl, returnUrl: i.returnUrl, methods: [i.method], metadata: i.metadata,
        ...(i.method === 'CARD' && { retryPolicy: { maxRetry: 3, retryEvery: 2 } }),
      });
      if (!s?.id || !s.url) throw gatewayError('Não foi possível iniciar a assinatura');
      return { id: s.id, url: s.url };
    },
    async getSubscription(id) {
      try {
        return await call<GatewaySubscription>(`/subscriptions/get?id=${encodeURIComponent(id)}`, 'GET');
      } catch {
        return null; // enriquecimento e best-effort
      }
    },
    async cancelSubscription(id) {
      await call('/subscriptions/cancel', 'POST', { id });
    },
  };
}

/** Fake em memoria para testes. */
export function fakeGateway(): PaymentGateway & { calls: string[]; subscriptions: Map<string, GatewaySubscription> } {
  const calls: string[] = [];
  const subscriptions = new Map<string, GatewaySubscription>();
  let n = 0;
  return {
    calls, subscriptions,
    async createCustomer() { calls.push('createCustomer'); return { id: `cus_${++n}` }; },
    async createSubscription(i) { calls.push(`createSubscription:${i.metadata.plan}:${i.method}`); return { id: `sub_${++n}`, url: `https://pay.test/${n}` }; },
    async getSubscription(id) { calls.push('getSubscription'); return subscriptions.get(id) ?? null; },
    async cancelSubscription() { calls.push('cancelSubscription'); },
  };
}

let override: PaymentGateway | null | undefined;
/** Testes: injeta (ou null = desabilita) o gateway. undefined volta ao padrao do env. */
export const setGateway = (g: PaymentGateway | null | undefined) => { override = g; };
export function getGateway(): PaymentGateway {
  if (override !== undefined) {
    if (!override) throw billingDisabled();
    return override;
  }
  if (!env.ABACATEPAY_API_KEY) throw billingDisabled();
  return abacatePayGateway(env.ABACATEPAY_API_KEY);
}
/** Nao lanca: usado so para enriquecer webhook. */
export const tryGateway = (): PaymentGateway | null => { try { return getGateway(); } catch { return null; } };
