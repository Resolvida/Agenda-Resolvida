import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, customType, date, foreignKey, index, inet, integer, jsonb, numeric,
  pgEnum, pgTable, primaryKey, smallint, text, time, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

// ---------- tipos custom ----------
const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => tstz('created_at').notNull().defaultNow();
const updatedAt = () => tstz('updated_at').notNull().defaultNow(); // trigger set_updated_at mantem

// ---------- enums ----------
export const platformRole = pgEnum('platform_role', ['user', 'master']);
export const memberRole = pgEnum('member_role', ['owner', 'admin']);
export const tenantSegment = pgEnum('tenant_segment', ['salon', 'barbershop', 'gym', 'clinic', 'services']);
export const siteStyle = pgEnum('site_style', ['clean', 'warm', 'bold']);
export const bookingMode = pgEnum('booking_mode', ['time', 'day']);
export const planTier = pgEnum('plan_tier', ['basic', 'pro', 'enterprise']);
export const subscriptionStatus = pgEnum('subscription_status', ['trial', 'active', 'past_due', 'canceled', 'expired']);
export const billingMethod = pgEnum('billing_method', ['CARD', 'PIX']);
export const appointmentStatus = pgEnum('appointment_status', ['active', 'completed', 'cancelled', 'no_show']);
export const cancelActor = pgEnum('cancel_actor', ['client', 'owner', 'master', 'system']);
export const invoiceStatus = pgEnum('invoice_status', ['PAID', 'PENDING', 'FAILED', 'REFUNDED']);
export const tokenPurpose = pgEnum('token_purpose', ['verify_email', 'reset_password']);
export const auditActor = pgEnum('audit_actor', ['user', 'master', 'client', 'system', 'webhook']);

// ---------- identidade ----------
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: citext('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name'),
    avatarUrl: text('avatar_url'),
    emailVerifiedAt: tstz('email_verified_at'),
    platformRole: platformRole('platform_role').notNull().default('user'),
    failedLoginCount: smallint('failed_login_count').notNull().default(0),
    lockedUntil: tstz('locked_until'),
    lastSignInAt: tstz('last_sign_in_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    uniqueIndex('users_email_key').on(t.email).where(sql`${t.deletedAt} is null`),
    check('users_email_format', sql`position('@' in ${t.email}) > 1`),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: bytea('token_hash').notNull().unique(),
    expiresAt: tstz('expires_at').notNull(),
    revokedAt: tstz('revoked_at'),
    replacedBy: uuid('replaced_by'),
    userAgent: text('user_agent'),
    ip: inet('ip'),
    createdAt: createdAt(),
  },
  (t) => [
    index('refresh_tokens_user_idx').on(t.userId),
    index('refresh_tokens_family_idx').on(t.familyId),
    foreignKey({ columns: [t.replacedBy], foreignColumns: [t.id], name: 'refresh_tokens_replaced_by_fk' }).onDelete('set null'),
  ],
);

export const oneTimeTokens = pgTable(
  'one_time_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: tokenPurpose('purpose').notNull(),
    tokenHash: bytea('token_hash').notNull().unique(),
    expiresAt: tstz('expires_at').notNull(),
    usedAt: tstz('used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('one_time_tokens_user_idx').on(t.userId, t.purpose)],
);

// ---------- tenancy ----------
export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: citext('slug').notNull(),
    name: text('name').notNull(),
    segment: tenantSegment('segment').notNull().default('salon'),
    phone: text('phone').notNull(),
    email: citext('email'),
    logoKey: text('logo_key'),
    primaryColor: text('primary_color').notNull().default('#ec4899'),
    siteStyle: siteStyle('site_style').notNull().default('warm'),
    bio: text('bio'),
    address: text('address'),
    timezone: text('timezone').notNull().default('America/Sao_Paulo'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    uniqueIndex('tenants_slug_key').on(t.slug).where(sql`${t.deletedAt} is null`),
    check('tenants_name_len', sql`char_length(btrim(${t.name})) between 2 and 100`),
    check('tenants_phone_fmt', sql`${t.phone} ~ '^[0-9]{10,15}$'`),
    check('tenants_color_fmt', sql`${t.primaryColor} ~ '^#[0-9A-Fa-f]{6}$'`),
    check('tenants_slug_fmt', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) between 3 and 60`),
  ],
);

export const tenantMembers = pgTable(
  'tenant_members',
  {
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: memberRole('role').notNull().default('owner'),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.userId] }),
    index('tenant_members_user_idx').on(t.userId),
    uniqueIndex('tenant_members_one_owner').on(t.tenantId).where(sql`${t.role} = 'owner'`),
  ],
);

export const tenantSettings = pgTable(
  'tenant_settings',
  {
    tenantId: uuid('tenant_id').primaryKey().references(() => tenants.id, { onDelete: 'cascade' }),
    bookingMode: bookingMode('booking_mode').notNull().default('time'),
    openTime: time('open_time'),
    closeTime: time('close_time'),
    lunchStart: time('lunch_start'),
    lunchEnd: time('lunch_end'),
    slotIntervalMinutes: smallint('slot_interval_minutes').notNull().default(30),
    openWeekdays: smallint('open_weekdays').array().notNull().default(sql`'{1,2,3,4,5,6}'::smallint[]`),
    minNoticeMinutes: integer('min_notice_minutes').notNull().default(120),
    maxAdvanceDays: smallint('max_advance_days').notNull().default(90),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('ts_interval', sql`${t.slotIntervalMinutes} between 5 and 720`),
    check('ts_notice', sql`${t.minNoticeMinutes} >= 0`),
    check('ts_advance', sql`${t.maxAdvanceDays} between 1 and 365`),
    check('ts_weekdays', sql`cardinality(${t.openWeekdays}) > 0 and ${t.openWeekdays} <@ array[0,1,2,3,4,5,6]::smallint[]`),
    check('ts_hours', sql`${t.bookingMode} = 'day' or (${t.openTime} is not null and ${t.closeTime} is not null and ${t.closeTime} > ${t.openTime})`),
    check('ts_lunch_pair', sql`(${t.lunchStart} is null) = (${t.lunchEnd} is null)`),
    check('ts_lunch_range', sql`${t.lunchStart} is null or (${t.lunchEnd} > ${t.lunchStart} and ${t.lunchStart} >= ${t.openTime} and ${t.lunchEnd} <= ${t.closeTime})`),
  ],
);

export const tenantClosures = pgTable(
  'tenant_closures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    reason: text('reason'),
  },
  (t) => [unique('tenant_closures_tenant_date_key').on(t.tenantId, t.date)],
);

// ---------- catalogo (nunca DELETE fisico com historico: use archived_at) ----------
export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    durationMinutes: smallint('duration_minutes').notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull().default('0'),
    capacity: smallint('capacity').notNull().default(1), // >1 = turma / vagas por dia
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: tstz('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('services_tenant_id_key').on(t.tenantId, t.id),
    index('services_tenant_idx').on(t.tenantId, t.active, t.sortOrder).where(sql`${t.archivedAt} is null`),
    check('services_name_len', sql`char_length(btrim(${t.name})) between 1 and 100`),
    check('services_duration', sql`${t.durationMinutes} between 5 and 720`),
    check('services_price', sql`${t.price} >= 0`),
    check('services_capacity', sql`${t.capacity} between 1 and 500`),
  ],
);

export const professionals = pgTable(
  'professionals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    roleTitle: text('role_title').notNull().default('Profissional'),
    phone: text('phone'),
    avatarKey: text('avatar_key'),
    active: boolean('active').notNull().default(true),
    archivedAt: tstz('archived_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('professionals_tenant_id_key').on(t.tenantId, t.id),
    index('professionals_tenant_idx').on(t.tenantId, t.active).where(sql`${t.archivedAt} is null`),
    check('professionals_name_len', sql`char_length(btrim(${t.name})) between 1 and 100`),
    check('professionals_phone_fmt', sql`${t.phone} is null or ${t.phone} ~ '^[0-9]{10,15}$'`),
  ],
);

// ---------- clientes e agenda ----------
export const clients = pgTable(
  'clients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: citext('email'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('clients_tenant_phone_key').on(t.tenantId, t.phone),
    unique('clients_tenant_id_key').on(t.tenantId, t.id),
    index('clients_tenant_name_idx').on(t.tenantId, t.name),
    check('clients_name_len', sql`char_length(btrim(${t.name})) between 2 and 100`),
    check('clients_phone_fmt', sql`${t.phone} ~ '^[0-9]{10,15}$'`),
  ],
);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull(),
    serviceId: uuid('service_id').notNull(),
    professionalId: uuid('professional_id').notNull(),
    clientId: uuid('client_id').notNull(),
    // snapshots: historico imutavel mesmo se servico/profissional/cliente mudarem
    serviceName: text('service_name').notNull(),
    professionalName: text('professional_name').notNull(),
    clientName: text('client_name').notNull(),
    clientPhone: text('client_phone').notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull().default('0'),
    durationMinutes: smallint('duration_minutes').notNull(),
    startsAt: tstz('starts_at').notNull(),
    endsAt: tstz('ends_at').notNull(),
    allDay: boolean('all_day').notNull().default(false), // modo 'day'
    exclusive: boolean('exclusive').notNull().default(true), // false = turma (capacity > 1)
    status: appointmentStatus('status').notNull().default('active'),
    manageTokenHash: bytea('manage_token_hash'),
    cancelledAt: tstz('cancelled_at'),
    cancelledBy: cancelActor('cancelled_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('appointments_range', sql`${t.endsAt} > ${t.startsAt}`),
    check('appointments_phone_fmt', sql`${t.clientPhone} ~ '^[0-9]{10,15}$'`),
    check('appointments_price', sql`${t.price} >= 0`),
    // NO ACTION (nao RESTRICT): permite o CASCADE do tenant apagar tudo no mesmo statement
    foreignKey({ columns: [t.tenantId, t.serviceId], foreignColumns: [services.tenantId, services.id], name: 'appointments_service_fk' }).onDelete('no action'),
    foreignKey({ columns: [t.tenantId, t.professionalId], foreignColumns: [professionals.tenantId, professionals.id], name: 'appointments_professional_fk' }).onDelete('no action'),
    foreignKey({ columns: [t.tenantId, t.clientId], foreignColumns: [clients.tenantId, clients.id], name: 'appointments_client_fk' }).onDelete('no action'),
    foreignKey({ columns: [t.tenantId], foreignColumns: [tenants.id], name: 'appointments_tenant_fk' }).onDelete('cascade'),
    index('appointments_tenant_start_idx').on(t.tenantId, t.startsAt),
    index('appointments_prof_start_idx').on(t.professionalId, t.startsAt).where(sql`${t.status} = 'active'`),
    index('appointments_phone_idx').on(t.tenantId, t.clientPhone, t.startsAt).where(sql`${t.status} = 'active'`),
    index('appointments_client_idx').on(t.clientId),
    index('appointments_service_idx').on(t.serviceId),
    // EXCLUDE appointments_no_overlap: ver drizzle/0002_appointments_exclusion.sql (custom)
  ],
);

// ---------- cobranca ----------
export const tenantSubscriptions = pgTable(
  'tenant_subscriptions',
  {
    tenantId: uuid('tenant_id').primaryKey().references(() => tenants.id, { onDelete: 'cascade' }),
    plan: planTier('plan').notNull().default('basic'),
    status: subscriptionStatus('status').notNull().default('trial'),
    trialStartedAt: tstz('trial_started_at').notNull().defaultNow(),
    trialEndsAt: tstz('trial_ends_at').notNull().default(sql`now() + interval '5 days'`),
    currentPeriodEnd: tstz('current_period_end'),
    canceledAt: tstz('canceled_at'),
    billingMethod: billingMethod('billing_method'),
    provider: text('provider').notNull().default('abacatepay'),
    providerCustomerId: text('provider_customer_id'),
    providerSubscriptionId: text('provider_subscription_id'),
    providerCheckoutId: text('provider_checkout_id'),
    taxIdEncrypted: bytea('tax_id_encrypted'),
    reminderStage: smallint('reminder_stage').notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('tenant_subscriptions_provider_sub_key').on(t.providerSubscriptionId).where(sql`${t.providerSubscriptionId} is not null`),
    index('tenant_subscriptions_status_idx').on(t.status, t.trialEndsAt),
    check('tenant_subscriptions_reminder', sql`${t.reminderStage} between 0 and 3`),
  ],
);

export const billingEvents = pgTable(
  'billing_events',
  {
    id: text('id').primaryKey(), // id do evento do provedor (idempotencia)
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    providerSubscriptionId: text('provider_subscription_id'),
    payload: jsonb('payload').notNull(),
    createdAt: createdAt(),
    processedAt: tstz('processed_at'),
  },
  (t) => [index('billing_events_tenant_idx').on(t.tenantId)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    providerPaymentId: text('provider_payment_id').unique(),
    amountCents: integer('amount_cents').notNull(),
    status: invoiceStatus('status').notNull(),
    method: billingMethod('method'),
    paidAt: tstz('paid_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('invoices_tenant_idx').on(t.tenantId, t.createdAt.desc()),
    check('invoices_amount', sql`${t.amountCents} >= 0`),
  ],
);

// ---------- auditoria ----------
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorType: auditActor('actor_type').notNull(),
    action: text('action').notNull(), // ex.: 'appointment.cancel', 'master.set_subscription'
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    diff: jsonb('diff'),
    ip: inet('ip'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_log_tenant_idx').on(t.tenantId, t.createdAt.desc())],
);

export type User = typeof users.$inferSelect;
export type Tenant = typeof tenants.$inferSelect;
export type TenantSettings = typeof tenantSettings.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Professional = typeof professionals.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type TenantSubscription = typeof tenantSubscriptions.$inferSelect;
