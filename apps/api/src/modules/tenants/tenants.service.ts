import { randomBytes } from 'node:crypto';
import { withTransaction, isUniqueViolation } from '../../db/client.js';
import type { Tenant, TenantSettings, TenantSubscription } from '../../db/schema.js';
import { conflict, forbidden, notFound, validation, AppError } from '../../shared/errors.js';
import { subscriptionAllows } from '../../shared/access.js';
import { writeAudit } from '../../shared/audit.js';
import { localStorage } from '../../shared/storage.js';
import { authRepository } from '../auth/auth.repository.js';
import { RESERVED_SLUGS } from './reserved-slugs.js';
import { tenantsRepository as repo } from './tenants.repository.js';
import { settingsIssues, type CreateTenantInput, type SettingsValues } from './tenants.schemas.js';

export const MAX_TENANTS_PER_USER = 3;
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export const tenantDto = (t: Tenant) => ({
  id: t.id,
  slug: t.slug,
  name: t.name,
  segment: t.segment,
  phone: t.phone,
  email: t.email,
  logoUrl: t.logoKey ? localStorage.urlFor(t.logoKey) : null,
  primaryColor: t.primaryColor,
  siteStyle: t.siteStyle,
  bio: t.bio,
  address: t.address,
  timezone: t.timezone,
  createdAt: t.createdAt,
});

export const settingsDto = (s: TenantSettings | null) =>
  s && {
    bookingMode: s.bookingMode,
    openTime: hhmm(s.openTime),
    closeTime: hhmm(s.closeTime),
    lunchStart: hhmm(s.lunchStart),
    lunchEnd: hhmm(s.lunchEnd),
    slotIntervalMinutes: s.slotIntervalMinutes,
    openWeekdays: s.openWeekdays,
    minNoticeMinutes: s.minNoticeMinutes,
    maxAdvanceDays: s.maxAdvanceDays,
  };

export const billingDto = (s: TenantSubscription | null) =>
  s && {
    plan: s.plan,
    status: s.status,
    trialEndsAt: s.trialEndsAt,
    currentPeriodEnd: s.currentPeriodEnd,
    method: s.billingMethod,
    hasSubscription: !!s.providerSubscriptionId,
    accessAllowed: subscriptionAllows(s),
  };

export const slugReserved = (slug: string) => RESERVED_SLUGS.has(slug);

const LOGO_TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/png': { ext: 'png', magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', magic: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};

export const tenantsService = {
  async slugAvailable(slug: string) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slugReserved(slug)) return false;
    return !(await repo.slugExists(slug));
  },

  async create(userId: string, input: CreateTenantInput) {
    if (slugReserved(input.slug)) throw conflict('SLUG_TAKEN', 'Este endereco nao esta disponivel');
    const settings: SettingsValues = {
      bookingMode: input.bookingMode,
      openTime: input.openTime,
      closeTime: input.closeTime,
      lunchStart: input.lunchStart,
      lunchEnd: input.lunchEnd,
      slotIntervalMinutes: input.slotIntervalMinutes,
      openWeekdays: input.openWeekdays,
      minNoticeMinutes: 120,
      maxAdvanceDays: 90,
    };
    const issue = settingsIssues(settings);
    if (issue) throw validation(issue);
    const user = await authRepository.findUserById(userId);
    try {
      const t = await withTransaction(async (tx) => {
        await repo.lockUser(tx, userId);
        if ((await repo.countOwned(tx, userId)) >= MAX_TENANTS_PER_USER) {
          throw conflict('TENANT_LIMIT', `Limite de ${MAX_TENANTS_PER_USER} negocios por conta`);
        }
        return repo.createAll(tx, {
          userId,
          tenant: {
            slug: input.slug,
            name: input.name,
            segment: input.segment,
            phone: input.phone,
            primaryColor: input.primaryColor,
            siteStyle: input.siteStyle,
          },
          settings,
          professionalName: user?.fullName?.slice(0, 100) || 'Profissional',
          service: { ...input.firstService, price: input.firstService.price.toFixed(2) },
        });
      });
      return { id: t.id, slug: t.slug };
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('SLUG_TAKEN', 'Este endereco ja esta em uso');
      throw err;
    }
  },

  async listMine(userId: string) {
    const rows = await repo.listMine(userId);
    return rows.map((r) => ({ ...tenantDto(r.tenant), role: r.role, settings: settingsDto(r.settings), billing: billingDto(r.subscription) }));
  },

  async get(tenantId: string) {
    const r = await repo.getFull(tenantId);
    if (!r) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    return { ...tenantDto(r.tenant), settings: settingsDto(r.settings), billing: billingDto(r.subscription) };
  },

  async update(tenantId: string, patch: Partial<Omit<Tenant, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>) {
    if (Object.keys(patch).length === 0) return this.get(tenantId);
    const t = await repo.updateTenant(tenantId, patch);
    if (!t) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    return this.get(tenantId);
  },

  async getSettings(tenantId: string) {
    const s = await repo.getSettings(tenantId);
    if (!s) throw notFound('Configuracoes nao encontradas');
    return settingsDto(s)!;
  },

  async updateSettings(tenantId: string, patch: Partial<SettingsValues>) {
    const cur = settingsDto(await repo.getSettings(tenantId));
    if (!cur) throw notFound('Configuracoes nao encontradas');
    const merged = { ...cur, ...patch } as SettingsValues;
    const issue = settingsIssues(merged);
    if (issue) throw validation(issue);
    await repo.updateSettings(tenantId, merged);
    return this.getSettings(tenantId);
  },

  async setLogo(tenantId: string, mimetype: string, data: Buffer) {
    const type = LOGO_TYPES[mimetype];
    if (!type || !type.magic(data)) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie uma imagem PNG, JPEG ou WebP');
    const full = await repo.getFull(tenantId);
    if (!full) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    const key = `tenants/${tenantId}/logo-${randomBytes(6).toString('hex')}.${type.ext}`;
    await localStorage.put(key, data);
    await repo.updateTenant(tenantId, { logoKey: key });
    if (full.tenant.logoKey) await localStorage.remove(full.tenant.logoKey);
    return { logoUrl: localStorage.urlFor(key) };
  },

  async removeLogo(tenantId: string) {
    const full = await repo.getFull(tenantId);
    if (!full) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    if (full.tenant.logoKey) {
      await repo.updateTenant(tenantId, { logoKey: null });
      await localStorage.remove(full.tenant.logoKey);
    }
  },

  async remove(tenantId: string, actorUserId: string, role: string) {
    if (role !== 'owner' && role !== 'master') throw forbidden('Somente o dono pode excluir o negocio');
    const full = await repo.getFull(tenantId);
    if (!full) throw notFound('Negocio nao encontrado', 'TENANT_NOT_FOUND');
    await withTransaction(async (tx) => {
      await repo.deleteTenant(tx, tenantId);
      await writeAudit(tx, {
        actorUserId,
        actorType: role === 'master' ? 'master' : 'user',
        action: 'tenant.delete',
        entity: 'tenant',
        entityId: tenantId,
        diff: { slug: full.tenant.slug, name: full.tenant.name },
      });
    });
    if (full.tenant.logoKey) await localStorage.remove(full.tenant.logoKey);
  },
};
