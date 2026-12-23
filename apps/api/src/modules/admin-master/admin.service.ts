import { sql } from 'drizzle-orm';
import { withTransaction } from '../../db/client.js';
import { conflict, notFound } from '../../shared/errors.js';
import { writeAudit } from '../../shared/audit.js';
import { offsetOf, paginated } from '../../shared/pagination.js';
import { localStorage } from '../../shared/storage.js';
import { adminRepository as repo } from './admin.repository.js';

type Actor = { id: string; ip?: string | null };
const audit = (a: Actor, tenantId: string | null, action: string, entity: string, entityId: string, diff?: unknown) => ({
  actorUserId: a.id,
  actorType: 'master' as const,
  tenantId,
  action,
  entity,
  entityId,
  diff,
  ip: a.ip ?? null,
});

export const adminService = {
  async accounts(q: { page: number; pageSize: number; q?: string; status?: string }) {
    const { rows, total } = await repo.listAccounts({ q: q.q, status: q.status, limit: q.pageSize, offset: offsetOf(q) });
    return paginated(rows, q, total);
  },
  async users(q: { page: number; pageSize: number; q?: string }) {
    const { rows, total } = await repo.listUsers({ q: q.q, limit: q.pageSize, offset: offsetOf(q) });
    return paginated(rows, q, total);
  },

  async setSubscription(a: Actor, tenantId: string, b: { plan: string; status: string; trialEndsAt?: Date; currentPeriodEnd?: Date | null }) {
    return withTransaction(async (tx) => {
      const before = await repo.getSubscription(tenantId, tx);
      if (!before || !(await repo.getTenant(tenantId, tx))) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
      const after = await repo.updateSubscription(
        tenantId,
        {
          plan: b.plan as never,
          status: b.status as never,
          ...(b.trialEndsAt && { trialEndsAt: b.trialEndsAt }),
          ...(b.currentPeriodEnd !== undefined && { currentPeriodEnd: b.currentPeriodEnd }),
        },
        tx,
      );
      await writeAudit(tx, audit(a, tenantId, 'master.set_subscription', 'tenant_subscription', tenantId, {
        before: { plan: before.plan, status: before.status, trialEndsAt: before.trialEndsAt, currentPeriodEnd: before.currentPeriodEnd },
        after: { plan: after!.plan, status: after!.status, trialEndsAt: after!.trialEndsAt, currentPeriodEnd: after!.currentPeriodEnd },
      }));
      return { plan: after!.plan, status: after!.status, trialEndsAt: after!.trialEndsAt, currentPeriodEnd: after!.currentPeriodEnd };
    });
  },

  async setOwner(a: Actor, tenantId: string, email: string) {
    await withTransaction(async (tx) => {
      if (!(await repo.getTenant(tenantId, tx))) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
      const u = await repo.getUserByEmail(email, tx);
      if (!u) throw notFound('Usuario nao encontrado', 'USER_NOT_FOUND');
      await repo.setOwner(tx, tenantId, u.id);
      await writeAudit(tx, audit(a, tenantId, 'master.set_owner', 'tenant', tenantId, { newOwnerId: u.id, email }));
    });
  },

  async deleteTenant(a: Actor, tenantId: string) {
    await withTransaction(async (tx) => {
      const t = await repo.getTenant(tenantId, tx);
      if (!t) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
      await repo.deleteTenant(tenantId, tx);
      await writeAudit(tx, audit(a, null, 'master.delete_tenant', 'tenant', tenantId, { slug: t.slug, name: t.name }));
      if (t.logoKey) await localStorage.remove(t.logoKey);
    });
  },

  async setMaster(a: Actor, userId: string, enabled: boolean) {
    await withTransaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('master-role', 0))`);
      const u = await repo.getUser(userId, tx);
      if (!u) throw notFound('Usuario nao encontrado', 'USER_NOT_FOUND');
      if (!enabled && u.platformRole === 'master' && (await repo.countMasters(tx)) <= 1) {
        throw conflict('LAST_MASTER', 'Nao e possivel remover o ultimo master');
      }
      await repo.setPlatformRole(userId, enabled ? 'master' : 'user', tx);
      await writeAudit(tx, audit(a, null, enabled ? 'master.promote' : 'master.demote', 'user', userId, { email: u.email }));
    });
  },

  async deleteUser(a: Actor, userId: string) {
    if (userId === a.id) throw conflict('CANNOT_DELETE_SELF', 'Voce nao pode excluir a propria conta');
    return withTransaction(async (tx) => {
      const u = await repo.getUser(userId, tx);
      if (!u) throw notFound('Usuario nao encontrado', 'USER_NOT_FOUND');
      if (u.platformRole === 'master') throw conflict('CANNOT_DELETE_MASTER', 'Rebaixe o master antes de excluir');
      const owned = await repo.ownedTenantIds(userId, tx);
      for (const id of owned) await repo.deleteTenant(id, tx);
      await repo.deleteUser(userId, tx);
      await writeAudit(tx, audit(a, null, 'master.delete_user', 'user', userId, { email: u.email, deletedTenants: owned }));
      return { deletedTenants: owned.length };
    });
  },
};
