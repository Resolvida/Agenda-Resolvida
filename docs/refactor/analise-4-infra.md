# Análise 4 - Infra, repositório, qualidade e segurança

Data: 2026-12-23. Escopo: raiz do repositório e arquivos fora de `src/`. Nenhum código do projeto foi alterado (apenas `node_modules/` foi instalado, ignorado pelo git, e este documento criado).

## 0. Linha de base do build (item 4)

| Comando | Resultado |
|---|---|
| `npm ci` | FALHA: `package.json` e `package-lock.json` fora de sincronia (faltam `@vitejs/plugin-react@4.7.0`, `@babel/*`, `react-refresh` etc. no lock). Usado `npm install --no-package-lock` (395 pacotes, 51 s) para não tocar no lock. |
| `npx tsc -p tsconfig.app.json --noEmit` | 0 erros (exit 0). Mas `strict:false`, `noImplicitAny:false`, `strictNullChecks:false`: a checagem é frouxa. |
| `npm run lint` | 0 erros, 15 avisos (maioria `react-refresh/only-export-components` em `ui/*`, `AuthContext`, `SaasContext`, `ScheduleContext`; 2 `react-hooks/exhaustive-deps` em `use-available-times.ts:17` e `PublicBooking.tsx:217`). `no-unused-vars` está desligado. |
| `npm run build` | OK em 4,3 s. Aviso: bundle único `index-*.js` 1.151 kB (gzip 333 kB), sem code-splitting. CSS 103 kB. |
| `npm audit --omit=dev` | Reporta vulnerabilidades (detalhe não coletado; rodar `npm audit` na fase de execução). `recharts@2` e `eslint@9.39` com avisos de deprecação. |
| Testes | Não existe runner. `src/lib/slots.test.ts` importa `bun:test` (com `@ts-expect-error`); sem `bun` instalado e sem script `test`, ele nunca roda. |

Ambiente: Node v25.8.0, npm, Docker presentes; `bun` AUSENTE (`which bun` vazio).

## 1. Inventário para REMOVER / consolidar

### 1.1 Arquivos e pastas

| Item | Evidência | Ação |
|---|---|---|
| `bun.lockb` | `package.json` declara `packageManager: bun@1.4.4`, mas bun não está instalado; `package-lock.json` coexiste, e Vercel (`buildCommand: npm run build`) usa npm. Dois lockfiles = fonte de verdade ambígua, e o `package-lock.json` está desatualizado (npm ci falha). | Remover `bun.lockb`; trocar `packageManager` por `npm@x`; regenerar lock. |
| `dev.sh`, `dev.ps1`, `dev.bat`, `iniciar.ps1`, `iniciar.bat` | 5 scripts para a mesma coisa: `iniciar.*` chama `dev.ps1 all`, `dev.bat` chama `dev.ps1`, `dev.ps1` chama `dev.sh` via WSL. `dev.ps1` tem caminho hardcoded de outro usuário (`/home/saulo/si_agendsmrnto_wha/...`) e distro `Ubuntu`. `dev.sh` depende do Supabase CLI em `~/.local/bin/supabase` e de `~/.local/node/bin`. Só README e `docs/COMANDOS_RAPIDOS.md` os citam. | Remover todos; substituir por `npm run dev`, `npm run db:up` e `docker compose`. |
| `supabase/apply_all.sql` (3.213 linhas) e `supabase/apply_hosted_pending.sql` (707 linhas) | Artefatos gerados a partir de `supabase/migrations/` (cabeçalho do próprio arquivo); só README (linha 192) os cita. Duplicam as migrations e envelhecem. | Remover (ou gerar sob demanda). |
| `supabase/aplicar_hosted.sh` | Hardcoda `PROJECT_REF` e host do pooler do projeto hospedado; recebe senha por argumento (vai para o histórico do shell e `ps`). Citado só no README. | Remover; migrations viram `npm run db:migrate` sobre `DATABASE_URL`. |
| `drizzle/` + `drizzle.config.ts` | Migrations drizzle 0000-0004 divergem das de `supabase/migrations/` (16 arquivos; a pasta drizzle para em 0004 e o snapshot em 0002). README linha 306 já diz que `drizzle/migrations/` não é a fonte. `drizzle.config.ts` usa `LOVABLE_DB_MIGRATION_URL` (herança Lovable). `drizzle-orm`, `drizzle-kit`, `postgres` não são importados em `src/`. | Remover do `apps/web`. Decisão para a equipe do backend: ou adotar drizzle como ORM da `apps/api` (reescrevendo o schema a partir das migrations SQL) ou descartá-lo. |
| `.lovable/` (north-star + 4 planos de 2026-11-06) | Só metadados do Lovable. Nenhum código referencia a pasta. O `north-star.md` pode ter valor de produto: revisar e migrar para `docs/` antes de apagar. | Remover (após migrar o que valer). |
| `components.json` | Config do shadcn CLI; útil só se continuar adicionando componentes por CLI. Fica em `apps/web`. | Mover. |
| `wrangler.jsonc` + `workers/billing-cron.ts` | Deploy Cloudflare Workers (assets + cron que chama a Edge Function `billing-cron`). Conflita com `vercel.json` (ver 2.4). Com API própria, o cron vira job da `apps/api`. | Remover na migração do billing. |
| `vercel.json` | Rewrite SPA. Candidato a ficar em `apps/web` se Vercel for o alvo. | Decidir alvo único. |
| `supabase/` inteira (functions, config.toml, seed, migrations) | Toda a Edge/`supabase-js` será substituída pela API. Migrations SQL são a fonte do schema a portar para `apps/api/db/migrations`. | Arquivar em `docs/legado/` ou remover após portar. |
| `.claude-flow/` | Versionado parcialmente: apenas `sessions/current.json` está em `git ls-files` (commit "feat(session)..."); `data/` vazio; um `session-*.json` novo não rastreado. Estado local de ferramenta, muda a cada execução e suja o `git status`. | `git rm --cached -r .claude-flow` e adicionar ao `.gitignore`. |
| `src/App.css` | 0 referências em `src/` e `index.html`. | Remover. |
| `public/placeholder.svg`, `public/favicon.svg`, `public/favicon.ico` | 0 referências em `src/`/`index.html` (o favicon real é `/logo.png`). `favicon.ico` pode ser usado implicitamente por navegadores: manter só se desejado. | Remover `placeholder.svg`, `favicon.svg`. |
| `public/images/estetica.jpg`, `public/images/hero-barber.jpg` | 0 referências (as demais imagens têm 2). | Remover. |
| `src/components/ui/*` não importados | Sem nenhum import em `src/`: accordion, alert-dialog, alert, aspect-ratio, avatar, breadcrumb, carousel, chart, checkbox, collapsible, command, context-menu, drawer, form, hover-card, input-otp, menubar, navigation-menu, pagination, popover, progress, resizable, scroll-area, sidebar, slider, textarea, toggle-group (27 arquivos). Remover `sidebar` torna `hooks/use-mobile.tsx` também órfão (único importador é `sidebar.tsx`); `chart.tsx` é o único com `recharts` além de `RevenueChart.tsx`. Verificar com `knip` antes de apagar (shadcn é regenerável). | Remover em lote na migração para `apps/web`. |
| `.env` | Ver seção 2: contém credenciais; está no `.gitignore` agora, mas já foi commitado. | Rotacionar e manter fora do repo. |
| `README.md` | 307 linhas; começa com texto padrão Lovable (URLs `lovable.dev/projects/...`, "Simply visit..."). | Reescrever (seção 5). |
| `docs/*.md` | `COMANDOS_RAPIDOS.md` e `EXECUCAO_LOCAL_POSTGRES.md` descrevem o fluxo dev.sh/WSL/Supabase CLI (obsoletos após o refactor); `ABACATE_PAY.md` e `MODOS_DE_AGENDAMENTO.md` seguem úteis (a primeira cita wrangler). | Reaproveitar o conteúdo de domínio; apagar o de scripts. |

### 1.2 Dependências do package.json

Método: grep dos nomes em `src/` (excluindo os 27 componentes `ui/` órfãos) e nos configs.

CONFIRMADAS não usadas por código vivo (só importadas por componentes `ui/` órfãos ou por ninguém):

- `zod`, `@hookform/resolvers`, `react-hook-form` (0 imports em `src/` exceto `ui/form.tsx`, órfão). Se o front for ganhar formulários validados contra a API, manter `zod` (e compartilhá-lo em `packages/shared`); caso contrário remover os três.
- Radix: `react-alert-dialog`, `react-aspect-ratio`, `react-avatar`, `react-checkbox`, `react-collapsible`, `react-context-menu`, `react-hover-card`, `react-menubar`, `react-navigation-menu`, `react-popover`, `react-progress`, `react-scroll-area`, `react-slider`, `react-toggle-group`.
- Outras: `cmdk`, `embla-carousel-react`, `input-otp`, `react-resizable-panels`, `vaul`.
- `@radix-ui/react-accordion`, `react-tabs`, etc.: conferir um a um com `knip` (o laço acima só marcou os listados como não usados).

Usadas só por configuração (manter): `tailwindcss-animate` (tailwind.config.ts), `autoprefixer`/`postcss`/`tailwindcss`, `@vitejs/plugin-react`, `lovable-tagger` (vite.config.ts; remover junto com o legado Lovable, injeta atributos `data-lov-*` em dev), `typescript-eslint`, `globals`, `@eslint/js`, plugins do eslint.

Não usadas por nenhum lugar do front: `drizzle-orm`, `drizzle-kit`, `postgres` (só `drizzle.config.ts`, a remover), `@tailwindcss/typography` (0 referências em tailwind.config.ts), `@types/react`/`@types/react-dom`/`@types/node` são tipos: manter (`@types/node` só se o vite.config usar `path`, e usa).

Também: `package.json` tem `name: "vite_react_shadcn_ts"` (nome do template) e `version 0.0.0`.

### 1.3 Scripts duplicados por SO

`dev.sh` (bash/WSL), `dev.ps1` + `dev.bat` (Windows wrapper), `iniciar.ps1` + `iniciar.bat` (alias de `dev.ps1 all`). Mesma função, 5 arquivos, dependentes de WSL e de paths pessoais. Substituto único, multiplataforma: scripts npm + `docker compose`.

## 2. Segurança e higiene

### 2.1 Segredos no repositório e no histórico

- `.env` (321 bytes) contém credenciais em TEXTO CLARO, inclusive em COMENTÁRIOS: o cabeçalho (linhas 1 a 5 aprox.) traz um e-mail de conta e uma senha de acesso às consoles Cloudflare e Supabase ("Acessos a cloud"). Abaixo, 3 variáveis `VITE_SUPABASE_*` (project id, publishable key, URL), que são públicas por natureza (vão no bundle), mas a senha é crítica. Valores não reproduzidos aqui.
- Histórico git: `git log --all -- .env` lista 3 commits: `0911a9e`, `1aa2c56` (adição/alterações) e `73b9e68` ("remover arquivo .env com credenciais sensíveis", HEAD~). Remover o arquivo do HEAD NÃO apaga do histórico; o repositório tem remoto `origin` em `github.com/Resolvida/Agenda-Resolvida` (108 commits), então os segredos podem estar expostos remotamente. (Não inspecionei o conteúdo das versões antigas; assuma que a senha da conta cloud e possivelmente outras chaves estão nelas.)
- Ações: (1) ROTACIONAR AGORA a senha da conta e e-mail citados (Cloudflare, Supabase, Google) e qualquer chave que já tenha estado em `.env`; ativar 2FA. (2) Reescrever o histórico com `git filter-repo --path .env --invert-paths` (e force-push, coordenado com todos os colaboradores) ou, se o repo for privado e as credenciais já rotacionadas, aceitar o risco residual. (3) Remover o comentário com credenciais do `.env` local (guardar em gerenciador de senhas). (4) Adicionar `gitleaks` (pre-commit e CI).
- `.gitignore` já ignora `.env`, `.env.local`, `.env.*.local`, mas deve ignorar `.env.*` exceto `.env.example`.
- Hardcodes sensíveis/pessoais: `supabase/aplicar_hosted.sh` tem `PROJECT_REF` e host do pooler; `dev.ps1` tem path de usuário e distro; `dev.sh` tem a publishable key local padrão do Supabase (valor público conhecido, risco baixo); `wrangler.jsonc` nomeia o worker `agenda-09-11`.
- `.env.example` (raiz) está correto (placeholders) mas só cobre Supabase, e menciona `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET` apenas em comentário.
- `supabase/.env.example` existe (não inspecionado em detalhe por conter variáveis de ambiente do CLI).

### 2.2 `.claude-flow` versionado

Sim, parcialmente (`sessions/current.json`, modificado agora; `session-*.json` untracked). Não deveria: são artefatos de ferramenta local, geram ruído e podem conter prompts/metadados. Remover do índice e ignorar. Idem `.claude/settings.local.json` se vier a existir.

### 2.3 Higiene geral

- `packageManager` desatualizado/inconsistente com o ambiente (bun) e lock fora de sincronia (`npm ci` quebra; um CI com `npm ci` falharia).
- Sem `.github/` (nenhum CI), sem `.editorconfig`, sem Prettier, sem teste executável, sem `.nvmrc`/`engines`.
- TypeScript permissivo (strict off): na migração para monorepo, ligar `strict` gradualmente no `apps/web` e começar `apps/api` com `strict:true`.
- `public/_headers` (Cloudflare Pages/Workers) define cache e cabeçalhos de segurança, mas Vercel ignora `_headers`: com Vercel, os cabeçalhos não se aplicam; falta CSP.
- Bundle monolítico de 1,15 MB: usar `React.lazy` por rota (admin, master, landing).
- Docs com `LOVABLE_DB_MIGRATION_URL` e `lovable-tagger`: resíduos da plataforma Lovable (também `src/integrations/supabase/previewAuthStorage.ts`, específico de preview Lovable).

### 2.4 Deploy conflitante: Vercel x Cloudflare Workers

- `vercel.json` (framework vite, rewrite SPA) e `wrangler.jsonc` (Worker `agenda-09-11` servindo `./dist` como assets + cron `0 8,20 * * *`) descrevem dois alvos para o mesmo `dist/`. O README (linhas 261-282) documenta Vercel; `docs/ABACATE_PAY.md` documenta wrangler para o cron. O commit `6b0d8d7` ("reexecutar build apos erro 10013 da API da Cloudflare") indica que o deploy real roda no Cloudflare. `public/_headers` só vale no Cloudflare.
- Recomendação: escolher UM alvo. Com `apps/api` própria e Postgres, o cron de faturamento vira job interno (ex.: `node-cron`/pg-boss ou cron do host) e o Worker deixa de existir; `apps/web` publica como estático (Cloudflare Pages ou Vercel) e fala com a API via `VITE_API_URL`. Remover o arquivo do alvo não escolhido.

## 3. Proposta de estrutura do monorepo

Gerenciador: npm (workspaces). Justificativa: bun não está instalado, npm vem com Node 25, o Vercel/Cloudflare já usam `npm run build`, e workspaces cobrem o escopo. pnpm só valeria com muitos pacotes. Fixar `engines.node >= 22` e `.nvmrc` com `22` (LTS, CI estável; Node 25 local é compatível).

```
Agenda-Resolvida/
├─ apps/
│  ├─ web/                 # atual src/, index.html, vite/tailwind/postcss/components.json, public/
│  │  ├─ src/
│  │  ├─ .env.example      # VITE_API_URL=http://localhost:3000
│  │  ├─ package.json  tsconfig.json  vite.config.ts  eslint.config.js
│  └─ api/                 # Node + (Fastify|Express|Hono) + driver pg/drizzle
│     ├─ src/ (routes, modules, db, jobs/billing-cron)
│     ├─ db/migrations/    # SQL portado de supabase/migrations
│     ├─ db/seed.sql       # portado de supabase/seed.sql
│     ├─ .env.example      # DATABASE_URL, JWT_SECRET, CRON_SECRET, ABACATEPAY_*, CORS_ORIGIN
│     └─ package.json  tsconfig.json
├─ packages/
│  └─ shared/              # opcional: tipos/zod schemas dos contratos (DTOs), usado por web e api
├─ docs/                   # arquitetura.md, desenvolvimento-local.md, ABACATE_PAY.md, MODOS_DE_AGENDAMENTO.md, refactor/
├─ .github/workflows/ci.yml
├─ docker-compose.yml
├─ Makefile                # opcional (atalhos)
├─ .editorconfig  .gitignore  .gitattributes  .nvmrc  .prettierrc  .prettierignore
├─ eslint.config.js        # base compartilhada (flat config), estendida em cada app
├─ tsconfig.base.json
├─ package.json            # private, workspaces, scripts orquestradores
├─ package-lock.json
└─ README.md
```

`packages/shared` só se justifica se houver contrato compartilhado (zod schemas, tipos de agendamento, regras de slots); começar sem ele é aceitável e adicionar quando surgir o primeiro tipo duplicado.

### 3.1 package.json raiz (proposto)

```json
{
  "name": "agenda-resolvida",
  "private": true,
  "packageManager": "npm@10.9.0",
  "engines": { "node": ">=22" },
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev": "concurrently -n web,api -c cyan,green \"npm run dev -w apps/web\" \"npm run dev -w apps/api\"",
    "build": "npm run build --workspaces --if-present",
    "lint": "eslint .",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "test": "npm run test --workspaces --if-present",
    "format": "prettier --write .",
    "db:up": "docker compose up -d --wait postgres",
    "db:down": "docker compose down",
    "db:reset": "docker compose down -v && npm run db:up && npm run db:migrate && npm run db:seed",
    "db:migrate": "npm run db:migrate -w apps/api",
    "db:seed": "npm run db:seed -w apps/api"
  },
  "devDependencies": { "concurrently": "^9", "eslint": "^9", "prettier": "^3", "typescript": "^5.6" }
}
```

Em cada app: `dev`, `build`, `typecheck` (`tsc -p tsconfig.json --noEmit`), `test` (vitest, trocando `bun:test` em `slots.test.ts`). `apps/api` além de `db:migrate`/`db:seed` (runner simples sobre os `.sql`, ou `node-pg-migrate`/drizzle-kit).

### 3.2 docker-compose.yml (proposto)

```yaml
services:
  postgres:
    image: postgres:17
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-agenda}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-agenda}   # apenas dev local
      POSTGRES_DB: ${POSTGRES_DB:-agenda}
    ports: ["127.0.0.1:5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10
  mailpit:            # opcional: captura e-mails de confirmação/recuperação
    image: axllent/mailpit
    profiles: ["mail"]
    ports: ["127.0.0.1:8025:8025", "127.0.0.1:1025:1025"]
volumes:
  pgdata:
```

Bind em `127.0.0.1` evita expor o banco na rede. `docker compose up -d --wait` aproveita o healthcheck.

### 3.3 Padrões de qualidade

- `.editorconfig`: UTF-8, LF, indent 2, trim trailing whitespace, final newline.
- `.gitattributes`: `* text=auto eol=lf` (o projeto circula entre Windows/WSL; `.sh`/`.bat` mistos geram CRLF).
- `.gitignore` (raiz, adicionar): `node_modules`, `dist`, `.env`, `.env.*` com `!.env.example`, `.claude-flow/`, `.claude/settings.local.json`, `coverage`, `*.tsbuildinfo`, `.wrangler/`, `pgdata`.
- `tsconfig.base.json`: `target ES2022`, `strict:true`, `skipLibCheck`, `moduleResolution: bundler` (web) / `NodeNext` (api); cada app estende. Web pode começar com `strict:false` por override e migrar.
- ESLint: um `eslint.config.js` raiz (flat) com `@eslint/js`, `typescript-eslint`, regras React só para `apps/web/**`; reativar `no-unused-vars` como warn (`argsIgnorePattern: "^_"`).
- Prettier: `.prettierrc` (`singleQuote`, `semi:false` ou o padrão já em uso no código; escolher o dominante para minimizar diff: o código usa aspas simples e sem ponto e vírgula em `workers/` e `lib/`, mas aspas duplas em `ui/` shadcn).
- Segurança: `gitleaks` em pre-commit (husky opcional) e no CI; `npm audit --omit=dev` no CI como aviso; Dependabot semanal.
- CI mínimo `.github/workflows/ci.yml`:

```yaml
name: ci
on: { push: { branches: [main] }, pull_request: {} }
jobs:
  check:
    runs-on: ubuntu-latest
    services:
      postgres: { image: "postgres:17", env: { POSTGRES_PASSWORD: agenda }, ports: ["5432:5432"],
        options: "--health-cmd pg_isready --health-interval 5s --health-retries 10" }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run build
      - run: npm test --if-present
```

- Makefile opcional: `make dev|up|down|reset|lint|build` apontando para os scripts npm (mantém DX para quem prefere `make`; não obrigatório).

### 3.4 Variáveis de ambiente

- `apps/web/.env.example`: `VITE_API_URL="http://localhost:3000"` (todas `VITE_*` são públicas).
- `apps/api/.env.example`: `PORT`, `DATABASE_URL=postgres://agenda:agenda@localhost:5432/agenda`, `JWT_SECRET` (gerar com `openssl rand -hex 32`), `CORS_ORIGIN=http://localhost:5173`, `CRON_SECRET`, `ABACATEPAY_API_KEY`, `ABACATEPAY_WEBHOOK_SECRET`, `SMTP_URL=smtp://localhost:1025` (mailpit), `GOOGLE_CLIENT_ID/SECRET` (se mantiver OAuth).
- Raiz: `.env.example` só com as variáveis do compose (`POSTGRES_*`).

### 3.5 Sequência sugerida de migração (infra)

1. Rotacionar credenciais e limpar `.env`; opcional `filter-repo`.
2. `git rm --cached -r .claude-flow`; ajustar `.gitignore`.
3. Remover `bun.lockb`, scripts SO, `apply_*.sql`, `aplicar_hosted.sh`, `drizzle*`, `.lovable`, órfãos de `public/` e `App.css`.
4. Criar `apps/web` com `git mv` (preserva histórico), ajustar paths de `vite.config`, `tailwind.config`, `components.json`, `tsconfig`.
5. Criar `apps/api` (esqueleto), `docker-compose.yml`, scripts `db:*`, portar migrations SQL.
6. Gerar novo `package-lock.json` (`npm install`) e validar `npm ci`.
7. Adicionar CI, `.editorconfig`, Prettier; trocar `bun:test` por vitest.
8. Escolher alvo de deploy; remover Vercel ou Cloudflare conforme decisão.
9. Reescrever README e docs.

## 4. Riscos e pendências para as outras frentes

- Lock desatualizado: qualquer CI atual falha em `npm ci`.
- Supabase Auth (GoTrue), RLS, funções RPC e Edge Functions (`abacatepay-webhook`, `billing-cron`, `create-checkout`) saem do Supabase: precisam de equivalente na `apps/api` (auth próprio com JWT/sessões, autorização por tenant na API em vez de RLS, ou manter RLS com `SET LOCAL`).
- `src/integrations/supabase/*` (cliente + `previewAuthStorage.ts`) vira cliente HTTP da API.
- Migrations têm timestamps de 2026-11 a 2026-12 e dependem de `auth.users`/roles do Supabase: o Postgres puro precisa de `auth` shim ou reescrita (tabela `users` própria).
- Seed local (`supabase/seed.sql`, 121 linhas) cria usuários demo via `auth`: reescrever.

## 5. Plano de documentação final

1. `README.md` (novo, curto, ~80 linhas): o que é o produto, stack, pré-requisitos (Node 22+, Docker), "Início rápido" em 5 comandos (`cp .env.example`, `npm install`, `npm run db:up`, `npm run db:migrate && npm run db:seed`, `npm run dev`), estrutura de pastas, tabela de scripts, links para `docs/`, licença/contato. Remover todo texto Lovable.
2. `docs/arquitetura.md`: diagrama (web SPA -> API -> Postgres; jobs de billing; webhook AbacatePay; e-mail), módulos da API, modelo multi-tenant (tenant, serviços, agendamentos, regras de horário, modos de agendamento), autenticação e papéis (master admin, dono do tenant, cliente), decisões (ADRs curtos: npm workspaces, Postgres 17, saída do Supabase, deploy único), contrato da API (link para OpenAPI se gerado), segurança e gestão de segredos.
3. `docs/desenvolvimento-local.md`: setup passo a passo (Windows/WSL/Linux/macOS usando só Docker + npm), variáveis de ambiente por app, banco (up/migrate/seed/reset, acesso via `psql`/`docker compose exec`), mailpit, rodar testes/lint/typecheck, troubleshooting (porta 5432 ocupada, Docker travado: aproveitar a seção "Docker Desktop travado" do `EXECUCAO_LOCAL_POSTGRES.md`), convenções de commit (Conventional Commits, já usadas no histórico), checklist antes de PR.
4. Manter e atualizar: `docs/ABACATE_PAY.md` (trocar instruções de wrangler/Edge Function pelo job/rota da API), `docs/MODOS_DE_AGENDAMENTO.md` (sem mudanças de infra).
5. Apagar: `docs/COMANDOS_RAPIDOS.md`, `docs/EXECUCAO_LOCAL_POSTGRES.md` (conteúdo útil migra para `desenvolvimento-local.md`), `.lovable/`.
6. Adicionar `SECURITY.md` curto (como reportar, política de segredos) e `CONTRIBUTING.md` opcional.
