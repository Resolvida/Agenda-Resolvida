# Arquitetura 

## Visão geral

```
Navegador ── apps/web (Vite, :5173) ── /api/* (proxy em dev) ──► apps/api (Fastify, :3333) ──► PostgreSQL 17
                                                                       └─► SMTP (Mailpit em dev) · AbacatePay (billing)
```

Toda regra de negócio e autorização vive na API. O banco guarda dados e garante integridade
(FKs, CHECKs, enums, `EXCLUDE` anti double-booking). Não há RLS, RPC nem lógica de negócio em SQL.

## API (`apps/api/src`)

```
app.ts / server.ts     composição do Fastify, plugins, módulos, shutdown
config/env.ts          variáveis de ambiente validadas com Zod
db/                    schema Drizzle, client, migrate, seed
shared/                erros, logger, jwt, segurança (argon2, tokens), mailer, storage, paginação, auditoria
plugins/auth.ts        decodifica JWT e expõe guards (requireAuth, requireTenantMember, requireTenantAccess, requireMaster)
modules/<x>/           routes (HTTP+Zod) -> service (regras) -> repository (único que usa Drizzle)
jobs/                  cron (node-cron) de trials e lembretes de cobrança, com advisory lock
```

Módulos: `auth`, `tenants`, `catalog` (serviços/profissionais), `scheduling` (agenda do dono),
`booking-public` (reserva sem login), `billing` (AbacatePay), `admin-master`.

Convenções: prefixo `/api/v1`; erros `{ "error": { "code", "message", "details?" } }`; ESM NodeNext (imports `.js`); TS strict.

### Autenticação

Access JWT de 15 min (em memória no front) + refresh opaco em cookie httpOnly com rotação e
revogação da família em caso de reuso. Login exige e-mail verificado; bloqueio temporário após 5 senhas erradas.

### Agendamento

- Slots são calculados na API (fuso do tenant). Preço e nome do serviço vêm sempre do servidor.
- Conflito: constraint `EXCLUDE` (btree_gist) por profissional + `pg_advisory_xact_lock` por (tenant, data) para turmas e modo dia.
- Reserva pública devolve um `manageToken`; consulta, cancelamento e reagendamento são por token (sem enumeração por telefone).
  Há rate limit por IP e por telefone e limite de agendamentos ativos por telefone.

### Billing

Trial de 5 dias; checkout AbacatePay (desabilitado com `503 BILLING_DISABLED` sem `ABACATEPAY_API_KEY`).
Webhook valida HMAC do corpo bruto, é idempotente por id de evento e respeita o plano do checkout.
Assinatura cancelada mantém acesso até `current_period_end`.

## Banco

Migrations em `apps/api/drizzle/` (drizzle-kit). `0000` extensões/funções, `0001` schema, `0002` constraint anti double-booking,
`0003` triggers de `updated_at`. As migrations `custom` (0000, 0002, 0003) não são regeneradas: edite e crie uma nova.
Alterou `db/schema.ts`? `npm run db:generate -w apps/api`.

## Web (`apps/web/src`)

```
app/       providers, rotas (React.lazy) e guards
features/  auth, landing, onboarding, workspace, admin, appointments, services, team, settings,
           public-booking, billing, master, demo   (cada uma com api/ components/ hooks/ pages/)
shared/    ui (shadcn), lib (http client com refresh), hooks, config, types
```

`shared/` não importa de `features/` nem de `app/` (regra de ESLint). Todo acesso a dados usa TanStack Query.
O modo demo da landing usa um adapter em memória (`features/demo`) e não toca a API.

## Pendências conhecidas

- Deploy de produção (alvo a definir; Vercel/Cloudflare antigos foram removidos).
- Endpoint de cancelamento de assinatura do AbacatePay não validado contra a API real.
- Reconciliação de trial com cartão quando o webhook se perde.
- Landing não dividida em seções; teste E2E de navegador ainda não existe.
