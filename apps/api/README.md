# apps/api

Fastify + TS + Zod + Drizzle (postgres-js). Node >= 22, ESM, `module: NodeNext`.

- Imports relativos SEMPRE com extensao `.js` (`import { db } from '../db/client.js'`), mesmo sendo arquivos `.ts`.
- `verbatimModuleSyntax`: tipos com `import type`.
- Config: copie `.env.example` para `.env`; leia variaveis so via `src/config/env.ts` (`env`).
- Banco: `npm run db:up` (raiz), `db:migrate`, `db:seed`. Schema em `src/db/schema.ts`; migrations em `drizzle/`
  (geradas com `npm run db:generate`; as `*_custom` sao SQL escrito a mao: nao regenere).
- Testes: `npm test` (os de banco exigem Postgres no ar e migrations aplicadas).
