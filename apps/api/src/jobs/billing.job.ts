import { and, eq, gt, isNull, lt, lte } from 'drizzle-orm';
import { db, sql as pg } from '../db/client.js';
import { tenantMembers, tenants, tenantSubscriptions, users } from '../db/schema.js';
import { env } from '../config/env.js';
import { getMailer } from '../shared/mail/mailer.js';

const LOCK_KEY = 7_201_001; // pg_try_advisory_lock: evita execucao simultanea (varias instancias/retries)
const DAY = 86_400_000;

/** Estagio devido: 1 se faltam >48h, 2 se >24h, senao 3 (janela: ate 3 dias antes do fim). */
export const dueStage = (trialEndsAt: Date, now: Date): number => {
  const left = trialEndsAt.getTime() - now.getTime();
  return left > 2 * DAY ? 1 : left > DAY ? 2 : 3;
};

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const body = (name: string, stage: number, endsAt: Date) => {
  const when = endsAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const lead = stage === 3 ? 'Seu período de teste termina em menos de 24 horas' : stage === 2 ? 'Seu período de teste termina amanhã' : 'Seu período de teste termina em breve';
  const link = `${env.WEB_ORIGIN}/planos`;
  return {
    subject: stage === 3 ? 'Último aviso: seu teste termina hoje' : 'Seu teste do Agenda Resolvida está acabando',
    html: `<p>Olá, ${esc(name)}!</p><p>${lead} (${when}).</p><p>Assine para manter sua agenda e a página de agendamento no ar: <a href="${link}">${link}</a></p>`,
    text: `Olá, ${name}! ${lead} (${when}). Assine em ${link}`,
  };
};

export interface BillingJobResult { ran: boolean; expired: number; reminders: number; emailsSent: number; failed: number }

/** Expira trials sem assinatura e assinaturas canceladas vencidas; envia lembretes (3 estagios). */
export async function runBillingJob(now = new Date()): Promise<BillingJobResult> {
  const conn = await pg.reserve(); // lock de sessao exige a mesma conexao ate o unlock
  try {
    const [lock] = await conn`select pg_try_advisory_lock(${LOCK_KEY}) as ok`;
    if (!lock?.ok) return { ran: false, expired: 0, reminders: 0, emailsSent: 0, failed: 0 };
    try {
      const t = tenantSubscriptions;
      const expired = await db.update(t).set({ status: 'expired' }).where(and(eq(t.status, 'trial'), lte(t.trialEndsAt, now), isNull(t.providerSubscriptionId))).returning({ id: t.tenantId });
      const ended = await db.update(t).set({ status: 'expired' }).where(and(eq(t.status, 'canceled'), lt(t.currentPeriodEnd, now))).returning({ id: t.tenantId });

      const soon = new Date(now.getTime() + 3 * DAY);
      const due = await db
        .select({ tenantId: t.tenantId, trialEndsAt: t.trialEndsAt, stage: t.reminderStage, name: tenants.name, tenantEmail: tenants.email })
        .from(t).innerJoin(tenants, eq(tenants.id, t.tenantId))
        .where(and(eq(t.status, 'trial'), isNull(t.providerSubscriptionId), gt(t.trialEndsAt, now), lte(t.trialEndsAt, soon), isNull(tenants.deletedAt)));

      let sent = 0, failed = 0, reminders = 0;
      for (const d of due) {
        const stage = dueStage(d.trialEndsAt, now);
        if (d.stage >= stage) continue;
        // reserva o estagio ANTES de enviar (atomico); desfaz se o envio falhar
        const claimed = await db.update(t).set({ reminderStage: stage }).where(and(eq(t.tenantId, d.tenantId), lt(t.reminderStage, stage))).returning({ id: t.tenantId });
        if (claimed.length === 0) continue;
        reminders++;
        const [owner] = await db.select({ email: users.email }).from(tenantMembers).innerJoin(users, eq(users.id, tenantMembers.userId))
          .where(and(eq(tenantMembers.tenantId, d.tenantId), eq(tenantMembers.role, 'owner'))).limit(1);
        const to = owner?.email ?? d.tenantEmail;
        try {
          if (!to) throw new Error('sem destinatario');
          await getMailer().send({ to, ...body(d.name, stage, d.trialEndsAt) });
          sent++;
        } catch (err) {
          failed++;
          await db.update(t).set({ reminderStage: d.stage }).where(and(eq(t.tenantId, d.tenantId), eq(t.reminderStage, stage)));
          console.error('[billing-job] falha ao enviar lembrete', d.tenantId, err instanceof Error ? err.message : err);
        }
      }
      return { ran: true, expired: expired.length + ended.length, reminders, emailsSent: sent, failed };
    } finally {
      await conn`select pg_advisory_unlock(${LOCK_KEY})`;
    }
  } finally {
    conn.release();
  }
}
