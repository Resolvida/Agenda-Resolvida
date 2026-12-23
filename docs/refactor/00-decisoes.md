# Decisões da refatoração (consolidação dos 4 relatórios)

Fontes: `analise-1-frontend.md`, `analise-2-banco.md`, `analise-3-backend.md`, `analise-4-infra.md`.
Este documento **prevalece** sobre os relatórios quando houver divergência.

## Arquitetura alvo

Monorepo npm workspaces (Node >= 22, npm):

```
apps/web   Vite + React + TS (feature-based). Sem Supabase. Fala só com a API via fetch.
apps/api   Fastify + TS + Zod + Drizzle (postgres-js) + jose + argon2 + nodemailer + pino.
docker-compose.yml   postgres:17 (porta host 5433) + mailpit (SMTP 1025, UI 8025)
```

Backend em camadas por módulo: `routes (controller)` -> `service` -> `repository`.
Nenhuma regra de negócio no SQL (sem RLS, sem RPC, sem trigger de negócio). Autorização na API.

## Respostas às decisões em aberto

| Tema | Decisão |
|---|---|
| `/legacy-nails` e cadeia single-tenant | **Removido** (rota, páginas, contexto, tabelas legadas, RPCs, `ADMIN_EMAIL` hardcoded) |
| Migração de dados / hashes do GoTrue | **Não há ETL.** Banco novo, vazio. Usuários se recadastram. Seed de dev cria dados demo |
| Google OAuth | **Fora de escopo** (botão removido) |
| Roles | `platform_role` em `users` (`user`/`master`) + `tenant_members.role` (`owner`/`admin`). Sem manager/staff |
| Master | Definido por `platform_role='master'` (seed usa `MASTER_EMAIL`). Nunca hardcoded em SQL |
| Limite de tenants por usuário | 3 |
| Acesso com assinatura `canceled` | Mantém acesso até `current_period_end`; depois bloqueia |
| Plano no webhook | Usar o plano do metadata do checkout (corrige bug `plan='basic'`) |
| Double-booking | Constraint `EXCLUDE USING gist` (btree_gist) por profissional + advisory lock na API p/ turma e modo dia |
| Turma / modo dia | Regras na API (service de scheduling) sob `pg_advisory_xact_lock(tenant, data)`. Sem tabela `service_sessions` |
| Anti-abuso agendamento público | Rate limit por IP e por telefone, limite de agendamentos ativos por telefone, `manage_token` para consultar/cancelar/reagendar, nunca sobrescrever nome de cliente existente |
| Preço/nome do serviço | Sempre calculado no servidor (snapshot no agendamento); cliente nunca envia |
| Horários | `timestamptz` + coluna `timezone` no tenant (default `America/Sao_Paulo`); dias de funcionamento em `time` |
| Cálculo de slots | Gerado na **API** (`GET .../availability`), front só exibe |
| Reagendamento | Mínimo 2h de antecedência (modo dia: até o dia anterior) |
| Bugs de regra a NÃO replicar | reativar cancelado sem revalidar conflito; concluir/cancelar com serviço inativo; profissional inativo contando no conflito; `plan='basic'` fixo |
| Storage de logo | Disco local (`UPLOAD_DIR`) servido por `/uploads/*` (dev). Interface `Storage` para trocar depois |
| Deploy | Fora de escopo agora (remover Vercel/Cloudflare). Documentar como "a definir" |
| Cron | `node-cron` dentro da API (jobs/), com advisory lock p/ não duplicar |
| Billing | AbacatePay mantido: checkout, webhook (HMAC do corpo bruto, idempotência por event id na mesma transação), cron de trial/lembretes. Sem chave => checkout desabilitado (503 claro) |
| Modo demo do front | Mantido, isolado em `features/demo` (adapter), sem tocar a API |

## Contrato REST

Fonte de verdade: **`analise-3-backend.md` seção 2** (prefixo `/api/v1`, erro `{ "error": { "code", "message", "details?" } }`,
paginação `page`/`pageSize` com `meta.total`). Ajustes por este documento:
rotas Google removidas; agendamento público retorna `manageToken`; disponibilidade em `GET /public/:slug/availability?date=&serviceId=&professionalId=`.
Qualquer desvio da implementação deve ser **anotado em `docs/refactor/contrato-desvios.md`** (append, uma linha por desvio), e quem consome (front) lê esse arquivo.

Auth: access JWT (15 min) devolvido no corpo e guardado **em memória** no front; refresh opaco em cookie httpOnly (`/api/v1/auth/refresh`, rotação, detecção de reuso).
CORS com `credentials` para `WEB_ORIGIN`.

## Banco

Modelo novo em `analise-2-banco.md` seção 4 (users, tokens de auth, tenants, tenant_members, tenant_settings, closures, services,
professionals, clients, appointments, subscriptions, invoices, billing_events, audit_log), ajustado pelas decisões acima
(sem `auth_identities`, sem service_sessions, roles reduzidas).
Migrations via **drizzle-kit** em `apps/api/drizzle/`, lista limpa e ordenada (3 custom SQL: extensões/enums, EXCLUDE, triggers `updated_at`).
Scripts: `db:migrate`, `db:seed`, `db:reset` (raiz).

## Frontend

Estrutura de `analise-1-frontend.md` seção 4 (`src/app`, `src/features/<x>/{api,components,hooks,pages}`, `src/shared/*`).
TanStack Query para todo fetch. `strict: true`. Rotas com `React.lazy`. Remover código morto e dependências sem uso.
`SaasContext` é desmontado em hooks por feature.

## Divisão do trabalho (implementação)

| Agente | Escopo (exclusivo, para não haver conflito) |
|---|---|
| A — Banco | `apps/api/src/db/**`, `apps/api/drizzle/**`, `apps/api/drizzle.config.ts`, seed, `apps/api/package.json`/tsconfig da API |
| B — API núcleo | `apps/api/src/{app,server,config,shared,plugins}/**`, `modules/{auth,tenants,catalog,admin-master}` |
| C — API negócio | `apps/api/src/modules/{scheduling,booking-public,billing}`, `jobs/**` |
| D — Frontend | `apps/web/**` inteiro |

Raiz, docker-compose, docs finais, README e CI: coordenador.
