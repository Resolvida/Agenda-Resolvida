import type { DbOrTx } from '../db/client.js';
import { auditLog } from '../db/schema.js';

export type AuditEntry = {
  tenantId?: string | null;
  actorUserId?: string | null;
  actorType: 'user' | 'master' | 'client' | 'system' | 'webhook';
  action: string;
  entity: string;
  entityId?: string | null;
  diff?: unknown;
  ip?: string | null;
};

export async function writeAudit(db: DbOrTx, e: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    tenantId: e.tenantId ?? null,
    actorUserId: e.actorUserId ?? null,
    actorType: e.actorType,
    action: e.action,
    entity: e.entity,
    entityId: e.entityId ?? null,
    diff: e.diff ?? null,
    ip: e.ip ?? null,
  });
}
