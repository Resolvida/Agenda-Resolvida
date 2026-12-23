import { db, withTransaction } from '../../db/client.js';
import { env } from '../../config/env.js';
import { AppError, conflict, notFound, validation } from '../../shared/errors.js';
import { subscriptionAllows } from '../../shared/access.js';
import { writeAudit } from '../../shared/audit.js';
import { getGateway, tryGateway } from './gateway.js';
import { isPlan, productId, type Method, type Plan } from './plans.js';
import { billingRepository as repo } from './billing.repository.js';
import { validTaxId } from './taxid.js';
import { eventSchema, HANDLED, tenantIdOf, toDate, type WebhookEvent } from './webhook.js';

const digits = (v?: string | null) => (v ?? '').replace(/\D/g, '');

export type WebhookResult = { received: true; processed: boolean; reason?: string };

export const billingService = {
  async status(tenantId: string) {
    const s = await repo.getSubscription(db, tenantId);
    if (!s) throw notFound('Assinatura não encontrada', 'SUBSCRIPTION_NOT_FOUND');
    return {
      plan: s.plan, status: s.status, trialEndsAt: s.trialEndsAt.toISOString(), currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
      canceledAt: s.canceledAt?.toISOString() ?? null, method: s.billingMethod, hasSubscription: !!s.providerSubscriptionId,
      accessAllowed: subscriptionAllows(s),
    };
  },

  async checkout(tenantId: string, user: { email: string }, b: { plan: Plan; method: Method; taxId?: string }, now = new Date()) {
    const gateway = getGateway(); // 503 BILLING_DISABLED sem chave
    const sub = await repo.getSubscription(db, tenantId);
    if (!sub) throw notFound('Assinatura não encontrada', 'SUBSCRIPTION_NOT_FOUND');
    if (sub.status === 'active' || sub.status === 'past_due' || (sub.status === 'trial' && sub.providerSubscriptionId)) {
      throw conflict('ALREADY_SUBSCRIBED', 'Este negócio já possui uma assinatura em andamento');
    }
    const tax = digits(b.taxId);
    if (tax && !validTaxId(tax)) throw validation('CPF/CNPJ inválido');
    const product = productId(b.plan, b.method);
    if (!product) throw new AppError(503, 'BILLING_DISABLED', 'Produto deste plano/forma de pagamento não configurado');

    const t = await repo.getTenantContact(tenantId);
    if (!t) throw notFound('Negócio não encontrado', 'TENANT_NOT_FOUND');
    const customer = await gateway.createCustomer({ email: t.email || user.email, name: t.name, cellphone: digits(t.phone) || undefined, taxId: tax || undefined });
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const s = await gateway.createSubscription({
      productId: product, customerId: customer.id, externalId: `tenant_${tenantId}_${b.method}_${ymd}`, method: b.method,
      completionUrl: `${env.WEB_ORIGIN}/admin?billing=return`, returnUrl: `${env.WEB_ORIGIN}/planos`,
      metadata: { tenantId, plan: b.plan, method: b.method },
    });
    await repo.updateSubscription(db, tenantId, { providerCustomerId: customer.id, providerCheckoutId: s.id, billingMethod: b.method });
    return { url: s.url, checkoutId: s.id, customerId: customer.id, plan: b.plan, method: b.method };
  },

  async cancel(tenantId: string, actorUserId: string | null, now = new Date()) {
    const sub = await repo.getSubscription(db, tenantId);
    if (!sub?.providerSubscriptionId) throw conflict('NO_SUBSCRIPTION', 'Não há assinatura para cancelar');
    if (sub.status === 'canceled' || sub.status === 'expired') return this.status(tenantId);
    await getGateway().cancelSubscription(sub.providerSubscriptionId);
    await withTransaction(async (tx) => {
      // mantem acesso ate current_period_end (regra do subscriptionAllows)
      await repo.updateSubscription(tx, tenantId, { status: 'canceled', canceledAt: now });
      await writeAudit(tx, { tenantId, actorUserId, actorType: 'user', action: 'billing.cancel', entity: 'subscription', entityId: sub.providerSubscriptionId });
    });
    return this.status(tenantId);
  },

  invoices: (tenantId: string) => repo.listInvoices(tenantId),

  /** Processa um evento ja autenticado (assinatura HMAC verificada na rota). */
  async handleEvent(rawPayload: unknown, now = new Date()): Promise<WebhookResult> {
    const parsed = eventSchema.safeParse(rawPayload);
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST', 'Evento inválido');
    const e = parsed.data;
    if (!(HANDLED as readonly string[]).includes(e.event)) return { received: true, processed: false, reason: 'ignored' };

    const tenantId = tenantIdOf(e);
    const subId = e.data?.subscription?.id ?? null;
    const sub = e.data?.subscription ?? {};

    // enriquece datas via gateway (best-effort, fora da transacao); nunca inventa datas
    let trialEnd = toDate(sub.trialEndsAt), periodEnd = toDate(sub.currentPeriodEnd);
    if (tenantId && subId && !periodEnd && e.event !== 'subscription.payment_failed') {
      const remote = await tryGateway()?.getSubscription(subId);
      trialEnd ??= toDate(remote?.trialEndsAt);
      periodEnd = toDate(remote?.currentPeriodEnd);
    }
    const eventAt = toDate(e.createdAt);

    return withTransaction(async (tx): Promise<WebhookResult> => {
      const cur = tenantId ? await repo.getSubscription(tx, tenantId, true) : null;
      const fresh = await repo.insertEvent(tx, {
        id: e.id, tenantId: cur ? tenantId : null, eventType: e.event, subscriptionId: subId, payload: rawPayload, createdAt: eventAt ?? undefined,
      });
      if (!fresh) return { received: true, processed: false, reason: 'duplicate' };
      if (!cur || !tenantId || !subId) return { received: true, processed: false, reason: 'unknown_tenant_or_subscription' };

      const adopts = e.event === 'subscription.trial_started' || e.event === 'subscription.completed';
      if (cur.providerSubscriptionId && cur.providerSubscriptionId !== subId && !adopts) return { received: true, processed: false, reason: 'other_subscription' };
      if (cur.providerSubscriptionId === subId && cur.status === 'canceled' && e.event !== 'subscription.cancelled') return { received: true, processed: false, reason: 'stale' };
      if (eventAt) {
        const last = await repo.latestProcessedEventAt(tx, subId, e.id);
        if (last && last > eventAt) return { received: true, processed: false, reason: 'stale' };
      }

      const ck = e.data?.checkout;
      const plan = isPlan(ck?.metadata?.plan) ? ck.metadata.plan : undefined; // plano do checkout (nao fixa 'basic')
      const m = (sub.method ?? ck?.methods?.[0] ?? '').toUpperCase();
      const method: Method | undefined = m === 'CARD' ? 'CARD' : m === 'PIX' ? 'PIX' : undefined;
      const base = { providerSubscriptionId: subId, ...(ck?.id && { providerCheckoutId: ck.id }), ...(method && { billingMethod: method }), ...(plan && { plan }) };

      switch (e.event as (typeof HANDLED)[number]) {
        case 'subscription.trial_started':
          await repo.updateSubscription(tx, tenantId, { ...base, status: 'trial', trialStartedAt: now, ...(trialEnd && { trialEndsAt: trialEnd }), currentPeriodEnd: null, canceledAt: null, reminderStage: 0 });
          break;
        case 'subscription.completed':
        case 'subscription.renewed': {
          await repo.updateSubscription(tx, tenantId, { ...base, status: 'active', ...(periodEnd && { currentPeriodEnd: periodEnd }), canceledAt: null, reminderStage: 0 });
          const pay = e.data?.payment;
          const cents = Math.round(pay?.amount ?? sub.amount ?? 0);
          if (pay?.id && cents > 0) {
            await repo.insertInvoice(tx, { tenantId, providerPaymentId: pay.id, amountCents: cents, status: 'PAID', method: method ?? cur.billingMethod, paidAt: eventAt ?? now });
          }
          break;
        }
        case 'subscription.payment_failed':
          if (cur.status !== 'canceled') await repo.updateSubscription(tx, tenantId, { status: 'past_due' });
          break;
        case 'subscription.cancelled':
          await repo.updateSubscription(tx, tenantId, { status: 'canceled', canceledAt: eventAt ?? now, ...(periodEnd && { currentPeriodEnd: periodEnd }) });
          break;
      }
      await repo.markProcessed(tx, e.id);
      return { received: true, processed: true };
    });
  },
};

export type { WebhookEvent };
