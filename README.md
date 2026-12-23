# Agenda Resolvida

SaaS multi-tenant de agendamento (salões, clínicas, estúdios): página pública de reserva por negócio,
painel do dono, assinatura com trial e painel master.

Monorepo (npm workspaces):

| Pasta | O que é |
|---|---|
| `apps/web` | SPA Vite + React + TypeScript + shadcn/ui + TanStack Query (organizada por feature) |
| `apps/api` | API Fastify + TypeScript + Zod + Drizzle ORM (módulos: auth, tenants, catalog, scheduling, booking-public, billing, admin-master) |
| `docker-compose.yml` | PostgreSQL 17 (porta 5433) e Mailpit (e-mails de dev) |
| `docs/` | Arquitetura, desenvolvimento local e decisões da refatoração |

## Rodar localmente

Pré-requisitos: Node >= 22, npm, Docker.

```bash
npm install
cp apps/api/.env.example apps/api/.env      # ajuste JWT_ACCESS_SECRET se quiser
npm run db:up        # sobe Postgres (5433) e aguarda ficar saudável
npm run db:migrate   # aplica as migrations
npm run db:seed      # dados demo
npm run dev          # API em :3333 + web em :5173
```

- Web: http://localhost:5173 · API: http://localhost:3333/api/v1/health · E-mails de dev: http://localhost:8025 (`docker compose up -d mailpit`)
- Contas do seed (somente dev): `owner@demo.local` / `Owner@12345` (tenant `demo-studio`, página pública em `/demo-studio`) e `master@agenda.local` / `Master@12345`.
- Zerar o banco: `npm run db:reset`.

## Scripts da raiz

`dev` · `build` · `lint` · `typecheck` · `test` · `db:up` · `db:down` · `db:migrate` · `db:seed` · `db:reset`

Os testes da API usam o Postgres do Docker (`npm run db:up` antes de `npm test`).

## Documentação

- [Arquitetura](docs/arquitetura.md)
- [Modos de agendamento](docs/MODOS_DE_AGENDAMENTO.md)
- [Decisões e análises da refatoração](docs/refactor/00-decisoes.md)
