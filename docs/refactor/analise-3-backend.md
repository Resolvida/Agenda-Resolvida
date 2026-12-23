# Análise 3 — Backend / Auth / Billing (Supabase -> API Node/TS + PostgreSQL)

Escopo: somente análise. Nenhum código do projeto foi alterado. O `.env` real não foi lido.
Convenção de evidência: `arquivo:linha`. `mig/` = `supabase/migrations/`, `fn/` = `supabase/functions/`.

---

## 0. Resumo executivo

- Toda a regra de negócio do backend vive em **funções SQL `SECURITY DEFINER` + RLS** (agendamento, onboarding, master, billing). O front nunca tem API própria: fala com PostgREST (`supabase.from`), RPC (`supabase.rpc`), Storage e 1 Edge Function (`create-checkout`).
- Na API nova, **RLS deixa de existir como fronteira de segurança**: cada regra de `is_tenant_member`/`tenant_has_access`/`is_master` vira um *guard/service* explícito, e cada `GRANT UPDATE (colunas)` vira um DTO com whitelist (zod).
- Superfície real que o front usa: **~35 operações** (seção 2). Tabelas `tenant_clients`, `invoices`, `billing_events` **não são lidas pelo front** (grep em `src/`), então endpoints para elas são opcionais.
- Achados mais graves: (1) `.env` já foi commitado no histórico git (commits `1aa2c56`, `0911a9e`; removido só em `73b9e68`) e `docs/ABACATE_PAY.md:121-123` admite service-role key exposta; (2) o webhook sempre grava `plan='basic'` (perde pro/enterprise); (3) não existe nenhum anti-abuso real no agendamento público; (4) e-mail do master hardcoded em migration; (5) fluxo legado `/legacy-nails` com e-mail admin hardcoded e "primeiro usuário vira admin".

---

## 1. Fluxos ponta a ponta

### 1.1 Cadastro (senha)
**Existe:** `AuthContext.register` (`src/contexts/AuthContext.tsx:263-290`) valida só `password.length >= 8` no cliente e chama `supabase.auth.signUp` com `data.full_name` e `emailRedirectTo=/auth/callback`. Sem sessão -> `requiresEmailConfirmation` (`:287`); `LoginPage.tsx:127-137` guarda `auth_next` no `sessionStorage` e mostra "confirme seu e-mail". Trigger `sync_user_profile` (`mig/20261206120000_profiles.sql:52-104`) cria `profiles` (provider, email_verified).

**Falhas/riscos:**
- Política de senha real é a do GoTrue: `supabase/config.toml:191` `minimum_password_length = 6` (front exige 8; `Admin.tsx:60` usa 6). Divergência front/back: o back novo deve ser a fonte da verdade.
- Enumeração de contas: `friendlyAuthError` mapeia "already registered" (`AuthContext.tsx:47-49`). Na API nova responder 202 genérico sempre.
- Sem rate limit próprio (depende do GoTrue: `AuthContext.tsx:50`).
- Histórico: houve **auto-confirm de todos os usuários** via trigger `auto_confirm_new_user` (`mig/20261112120000_auto_confirm_users.sql:16-54`, inclusive `UPDATE auth.users SET email_confirmed_at=now()` para contas pendentes `:51-54`). Foi removido em `mig/20261206120100_require_email_confirmation.sql:70-71`, mas **contas confirmadas à força na janela não foram revertidas**. Na migração de dados, tratar `email_confirmed_at` desses usuários como "não confiável" (ver seção 5).

### 1.2 Confirmação de e-mail
**Existe:** link do GoTrue -> `/auth/callback` (`src/pages/AuthCallback.tsx:39-58`): espera `isAuthenticated` (supabase-js troca o `code` PKCE sozinho, `src/integrations/supabase/client.ts` `detectSessionInUrl:true`), lê `auth_next` do `sessionStorage`, valida com `safeRedirectPath` (`AuthContext.tsx:93-97`, bloqueia open redirect `//`), timeout de 2 s (`AuthCallback.tsx:55`) -> erro. `resendConfirmation` (`AuthContext.tsx:319-329`). Local: e-mail cai no Mailpit (`README.md:166-168`, `config.toml:240` `enable_confirmations = true`).

**Falhas:** token de confirmação, expiração e reenvio são 100% do GoTrue (caixa-preta); a nova API precisa implementar tudo. `safeRedirectPath` não bloqueia `/\evil.com` nem `/%2F...` (só `startsWith('//')`); trocar por `new URL(v, origin).origin === origin`.

### 1.3 Login (senha e Google)
**Senha:** `signInWithPassword` (`AuthContext.tsx:292-302`). Sessão em `localStorage` via `brokeredPreviewStorage` (`client.ts`) -> token legível por XSS. Após login, `loadOwnedTenants` (`:148-201`) faz 3 queries diretas: `tenant_members` (role owner), `master_admins`, `profiles`; se master, ainda `from('tenants').select('id')` de **todos** os tenants (`:185-192`) e depois `SaasContext.tsx:225-229` baixa **todos** os appointments de todos os tenants para o master (não escala).
**Google:** `loginWithGoogle` (`AuthContext.tsx:304-317`) -> `signInWithOAuth` PKCE, `prompt: select_account`; credenciais só server-side (`.env.example:14-26`), config GoTrue em `config.toml` (desabilitado por padrão) e `README.md:206-227`. `profiles.provider != 'email'` => `email_verified=true` (`mig/20261206120000_profiles.sql:60-66`).
**Falhas:** autorização de rota é só client-side (`ProtectedRoute.tsx:79-185`, inclusive o bloqueio por trial vencido `:171-182` redireciona para `/planos` mas o que realmente protege é RLS/`tenant_has_access`; na API nova isso vira guard no servidor). `isOwnerOf` devolve `true` para master (`AuthContext.tsx:365-368`). Link de conta Google com e-mail já existente por senha: política de "account linking" delegada ao GoTrue; na API nova, se Google for implementado, só vincular se e-mail verificado.

### 1.4 Reset de senha
**Existe:** `requestPasswordReset` (`AuthContext.tsx:336-343`) com `redirectTo=/login?mode=recovery`; `LoginPage.tsx:85-95` mostra mensagem genérica (bom: sem enumeração no front); evento `PASSWORD_RECOVERY` liga `isPasswordRecovery` (`AuthContext.tsx:240`) -> modo `update-password` (`LoginPage.tsx:67,96-107`) -> `updateUser({password})` (`:345-353`).
**Falhas:** `config.toml:242` `secure_password_change=false` (troca de senha logado sem reautenticar); não há revogação explícita das outras sessões; `LoginPage.tsx:107` navega para `/admin` sem checar nada.

### 1.5 Onboarding (`create_tenant_with_owner`)
**Existe:** `Onboarding.tsx:272` chama o RPC (16 parâmetros). SQL final em `mig/20261120120000_booking_mode.sql:31-152`: exige `auth.uid()`, valida tudo (nome 2-100, slug `^[a-z0-9]+(-[a-z0-9]+)*$`, segmento, telefone >=10 dígitos, cor `#RRGGBB`, estilo, horários HH:MM, almoço coerente, weekdays 0-6, serviço duração 5-720 / preço >=0 / capacidade 1-500), cria `tenants` (plan `trial`, `subscription_status='trial'`, `trial_ends_at = now()+5 dias`, `email` = claim do JWT), `tenant_members(owner)`, `tenant_settings` (modo dia força 00:00-23:59 e sem almoço), `tenant_services` (1º serviço), `tenant_professionals` (1º nome do dono; cargo por segmento; gym sem almoço). Erro `slug_already_exists` via `ON CONFLICT DO NOTHING`. Rascunho do onboarding vive em `sessionStorage` (`onboarding_draft_v1`, `Onboarding.tsx:344,403`), logo é enviada depois por Storage (`Onboarding.tsx:292-309`).
**Falhas:**
- `/onboarding` **não está atrás de `ProtectedRoute`** (`src/App.tsx:50`): é intencional (wizard antes do login), mas a API deve exigir auth só no `POST /tenants`.
- **Sem limite de tenants por usuário**: um usuário cria N agendas e ganha N trials de 5 dias (farm de trial). Adicionar limite (ex.: 1 trial por usuário/`billing_tax_id`/e-mail).
- **Slug sem lista reservada**: `/:slug` é rota catch-all (`App.tsx:80`) e existem rotas fixas `login, planos, onboarding, admin, master, auth, agendar, legacy-nails, demo`; um slug `admin`/`planos` fica inalcançável ou sequestra rota. Criar blocklist.
- Telefone/cor/estilo validados em SQL, mas `service_minutes` e `slot_interval_minutes` recebem o mesmo valor (`:130-134`) — decisão de produto escondida; documentar.
- Criação multi-tabela já é atômica (função); no Node usar **uma transação** no service.

### 1.6 Roles (admin / master / owner)
**Existe:** 3 mecanismos coexistem:
1. `user_roles(app_role 'admin')` + `has_role()` — legado single-tenant (`mig/20261110120000_initial.sql:1-19`). `grant_first_admin` (`:10-17`) **dá admin ao primeiro usuário que existir no banco** (trigger em `auth.users`).
2. `tenant_members(role owner|manager|staff)` + `is_tenant_member()` (`mig/20261110120400:145-155`, redefinida com bypass master em `mig/20261112130000:61-72`).
3. `master_admins` + `is_master()` (`mig/20261112130000:21-58`), que **bypassa** `is_tenant_member`, `tenant_has_access` (`:75-92`) e `has_role` (`:94-110`).
Master por e-mail fixo: `register_master_user` com `lower(new.email)='sauloelicio554@gmail.com'` (`mig/20261206120100:89`, e backfill `:129`), só após `email_confirmed_at` (`:85`).
**Falhas:**
- E-mail do dono da plataforma **hardcoded em 2 migrations + `apply_all.sql` + README (`README.md:238`)**. Na API: `MASTER_EMAILS` via env/seed ou comando `npm run create-master`, nunca em código de migration.
- `manager`/`staff` existem no CHECK mas **nenhum fluxo do front os cria**; as policies tratam qualquer membro como dono (`tenant_owner_update` usa `is_tenant_member`). YAGNI: tratar só `owner` (+ master).
- RLS de UPDATE em `tenants` limita colunas por GRANT (`mig/20261110120400:~275`: `GRANT UPDATE (name, phone, email, logo_url, primary_color, site_style, bio, address)`); `subscription_status`, `plan`, `trial_ends_at`, `billing_*` não são graváveis pelo dono. **Na API, isso exige DTO whitelist** (risco de mass-assignment se alguém fizer `update(req.body)`).

### 1.7 Trial / assinatura / acesso
**Existe:** `tenant_has_access` = `subscription_status='active'` OU (`'trial'` e `trial_ends_at > now`) (`mig/20261110120400:158-174`; master sempre `true`). Usada por todas as escritas do dono e pelo booking público (`tenant_public_booking_enabled`). `billing_expire_trials` (`mig/20261119120000:225-247`) marca `expired` só trials **sem** `billing_subscription_id`.
**Falhas/bugs:**
- `past_due` e `canceled` perdem acesso **imediatamente**; `current_period_end` é gravado "para manter o fim do período" (`mig/20261119120000:~190-200`) mas **`tenant_has_access` nunca consulta `current_period_end`** -> assinante que cancela perde o que já pagou; sem carência para falha de cartão (cartão tem `retryPolicy` 3x, `fn/create-checkout/index.ts:170-172`, mas o 1º `payment_failed` já bloqueia).
- Trial com cartão (tem `subscription_id`) nunca é expirado pelo cron; depende do webhook `renewed` / `payment_failed`. Se o webhook se perder, o tenant fica `trial` com `trial_ends_at` vencido: continua bloqueado (por causa do `trial_ends_at > now`) mesmo que o gateway tenha cobrado. **Falta job de reconciliação** com `GET /subscriptions/get`.
- Gate de `/admin` é duplicado no front (`ProtectedRoute.tsx:171-182`); manter, mas o servidor é a fonte da verdade.

### 1.8 Checkout AbacatePay (`create-checkout`)
**Existe (`fn/create-checkout/index.ts`):** valida `tenantId`, `plan ∈ PLAN_PRICES`, `method ∈ CARD|PIX` (`:65-80`); autentica pelo JWT (`requireUser`, `:82-90`); `is_master` via client com JWT do usuário (`:94-101`); exige `tenant_members.role='owner'` ou master (`:103-116`); `customers/create` (upsert por taxId/e-mail/celular) -> `subscriptions/create` com `productId` do plano/método (env `ABACATE_PRODUCT_*`, `_shared/billing.ts:215-228`), `externalId = tenant_{id}_{method}_{yyyymmdd}` (`:156-157`), `completionUrl=/admin?billing=return`, `returnUrl=/planos`, metadata `{tenantId, plan, method}` (`:159-176`); persiste `billing_set_customer` (`:181-192`). Front: `src/lib/billing.ts:102-136`.
**Falhas:**
- **Não verifica se o tenant já tem assinatura ativa** -> assinatura duplicada (cobrança dupla). `externalId` por dia dá idempotência no gateway só no mesmo dia.
- Preço/plano: `PLAN_PRICES` existe (`_shared/billing.ts:230-234`) mas só valida a chave; o valor real vem do `productId` no gateway. Front duplica preços (`src/lib/billing.ts:15-37`). Fonte única de preços na API (`GET /billing/plans`).
- `billing_tax_id` (CPF/CNPJ) é salvo em texto puro; validação de CPF/CNPJ só no front (`src/lib/billing.ts:65-92`) -> repetir no servidor.
- `CORS *` (`_shared/billing.ts:27`).

### 1.9 Webhook AbacatePay
**Existe (`fn/abacatepay-webhook/index.ts`, `_shared/billing.ts:170-213`):** (a) segredo compartilhado (`x-webhook-secret` **ou** `?webhookSecret=` na URL, `:177`) comparado em tempo constante; (b) HMAC-SHA256 do **corpo bruto** com chave pública fixa base64 (`_shared/billing.ts:16-17`), comparada com `x-webhook-signature`; (c) idempotência pelo `payload.id` (`log_…`) como PK de `billing_events` (`mig/20261119120000:41-50`, e `ON CONFLICT DO NOTHING` + `IF NOT FOUND RETURN false` em `billing_apply_subscription_event` `:97-222`) — evento e update ficam na mesma transação (ótimo); fatura única por `billing_payment_id` (`invoices`, UNIQUE). Eventos: `trial_started/completed/renewed/payment_failed/cancelled` (`index.ts:56-62`); `checkout.completed` ignorado de propósito (`:140`). Tenant extraído do `externalId` ou `metadata.tenantId` validado como UUID (`:152-165`). Complementa dados com `GET /subscriptions/get` best-effort (`:170-177`).
**Falhas/bugs:**
- **BUG: `plan` sempre vira `'basic'`** em `trial_started` e `completed/renewed` (`mig/20261119120000:144,160`). O plano contratado (pro/enterprise) vem em `metadata.plan` (`create-checkout:173`) mas o webhook não o lê -> cliente paga Pro/Enterprise e o sistema grava Básico. O front limita features por plano (`BILLING_PLANS` highlights, `src/lib/billing.ts:15-37`), então isso vira bug funcional/financeiro.
- Query-string secret (`:177`) vaza em logs de proxy; manter só se o AbacatePay exigir; preferir header.
- Sem checagem de ordem/versão: `payment_failed` atrasado após `renewed` rebaixa para `past_due` (`:~178-186` atualiza se `<> 'canceled'`). Mitigar: comparar `event.createdAt`/ordem ou reconciliar via `subscriptions/get`.
- Falha do `fetch` remoto cai em fallback silencioso (`isoAfterDays(5)` / `isoAfterMonth()`, `index.ts:179-197`): datas inventadas se o gateway estiver fora.
- Chave pública de assinatura hardcoded no código (`_shared/billing.ts:16`): é pública, mas deve ir para env para rotação.
- Resposta 500 em erro -> o gateway reenvia (correto); resposta 401 vaza pouca informação (ok).
- Eventos de tenant inexistente retornam 200 `processed:false` (`index.ts:162-165`) sem gravar em `billing_events` — perde trilha de auditoria.

### 1.10 Cron de cobrança / lembretes
**Existe:** Cloudflare Worker `workers/billing-cron.ts:24-52` com `scheduled` (`wrangler.jsonc:18-20` `0 8,20 * * *` UTC) chama `POST {SUPABASE_URL}/functions/v1/billing-cron` com `Authorization: Bearer SERVICE_ROLE_KEY` + `x-cron-secret` (`:34-45`). A function (`fn/billing-cron/index.ts`) valida `x-cron-secret` em tempo constante (`:97-105`), roda `billing_expire_trials` (`:115-119`), `billing_get_due_reminders` (`:121-127`) e envia e-mail via Resend (`:145-157`), marcando `billing_mark_reminder_sent` **depois** do envio (`:170-182`).
**Regras (viram serviço):** estágios 1/2/3 = >48h, >24h, <=24h antes de `trial_ends_at`, janela `<= now()+3 dias`, só `status='trial'` sem `billing_subscription_id` (`mig/20261119120000:254-310`); estágio nunca regride (`greatest`, `:313-335`); destinatário = e-mail do owner (join `auth.users`) ou `tenants.email`.
**Falhas:**
- Sem lock: duas execuções simultâneas (retry do Worker, execução manual) enviam e-mails duplicados (envio antes da marcação, `:145-182`). Usar `pg_try_advisory_lock` ou `UPDATE ... RETURNING` atômico (marcar antes, desfazer se falhar).
- `fn/_shared/cron-auth.ts:5-6` (`LOVABLE_CRON_SECRET`) é **código morto** e não é importado por ninguém (grep). Não migrar.
- Sem `RESEND_API_KEY` o job conta como `skipped` e não marca (`:131-133`) -> ok, mas em dev vira silêncio total; na API usar o mesmo `Mailer` stub (log/Mailpit).
- Worker usa SERVICE_ROLE_KEY de produção em Cloudflare (`workers/billing-cron.ts:9,39`): com API própria some essa dependência.
- `wrangler.jsonc` também serve os assets estáticos do SPA (`:11-16`) — acoplamento deploy front + cron; a decisão de hosting do front é de outro agente.

### 1.11 Agendamento público (e "anti-abuso por telefone")
**Existe:** `get_public_tenant_page(slug)` (`mig/20261125120000_tenant_logo.sql:68-100`, anon) devolve tenant (sem e-mail/billing), settings, serviços ativos, profissionais ativos e `can_book`. `get_tenant_occupied_slots` (modo hora) / `get_tenant_day_availability` (modo dia) (`mig/20261120120000:155-270`). `book_tenant_appointment` (`:274-450`): exige `tenant_public_booking_enabled`, valida nome 2-100 e telefone 10-15 dígitos, data >= hoje em `America/Sao_Paulo`, serviço ativo, **preço e nome do serviço vêm do banco** (parâmetros `_service_name/_price` do cliente são ignorados — correto), `pg_advisory_xact_lock(hashtext(tenant||data))` para serializar (`:332`, `:~402`), regra `tenant_slot_conflict` (`mig/20261110120600:13-78`: capacidade >1 = turma, profissional, auto-atribuição por nome, etc.). Cliente: `find_tenant_appointments` (`mig/20261110120400:618-632`, até 10 futuros por telefone), `change_tenant_appointment` (cancelar/remarcar; telefone + id; `too_late` < 2 h em modo hora / data <= hoje em modo dia; `:452-578`). Trigger `sync_tenant_client` (`mig/20261110120500:42-69`) cria/atualiza `tenant_clients`.
**Não existe anti-abuso por telefone.** O telefone é usado apenas como *credencial fraca* de consulta/cancelamento. Concretamente:
- **Zero rate limit/CAPTCHA** em booking, lookup e change (RPCs concedidos a `anon`: `booking_mode.sql:~706-710`). Spam de reservas consome capacidade e polui a base.
- **Sem limite de agendamentos ativos por telefone** (nem por IP) — a regra "um telefone não reserva N vezes" não existe em SQL (`grep` em `booking_rules`/`booking_mode`: nada). Se o produto espera esse anti-abuso, **é requisito novo**, não migração.
- `find_tenant_appointments` devolve nome do cliente e ids a **qualquer um que saiba o telefone**; ids + telefone permitem cancelar/remarcar. Enumeração de telefones por força bruta (10-15 dígitos, sem throttle).
- `sync_tenant_client`: reservar com o telefone de outra pessoa **sobrescreve o nome** do cliente no CRM (`ON CONFLICT ... SET name = EXCLUDED.name`, `:55-59`) e `total_appointments` nunca decrementa em cancelamento.
- Fuso hardcoded `America/Sao_Paulo` em 8+ lugares.
**Proposta mínima:** `@fastify/rate-limit` por IP + por (tenant, telefone) nas rotas públicas; limite configurável de agendamentos ativos por telefone/tenant (default 3, constante em config); `manageToken` aleatório devolvido no `POST /appointments` e exigido junto do telefone para cancelar/remarcar (o front guarda em `localStorage`); `lookup` só retorna nome mascarado. CAPTCHA/OTP por SMS: **fora do escopo** (YAGNI) até haver abuso medido.

### 1.12 Master admin
**Existe:** `MasterDashboard.tsx:87-88` lista via `master_list_accounts` (join tenants + owner + 5 `count(*)` e `sum(price)` por tenant — N subqueries; `mig/20261112130000:156-226`) e `master_list_users` (lê `auth.users`, `:229-258`); ações: `master_set_subscription` (`:261-297`; permite setar qualquer plano/status/`trial_ends_at` — nunca toca em `billing_*`), `master_set_tenant_owner` (por e-mail, rebaixa donos atuais para `manager`, `:300-336`), `master_delete_tenant` (cascade, `:339-359`), `master_set_master` (nunca remove o último master, `:362-399`), `master_delete_user` (`mig/20261113120000:18-70`: não permite apagar a si mesmo nem outro master; apaga tenants em que é único owner; apaga `auth.users`). Todas checam `is_master()` dentro da função e devolvem erro `not_master`.
**Falhas:** operações destrutivas sem auditoria (quem apagou o quê); `master_set_subscription` pode ativar tenant sem assinatura real e o webhook depois sobrescreve (sem flag "override manual"); `master_set_master` não exige reautenticação; e-mail master fixo (1.6). `master_delete_user` apaga dados de clientes finais sem soft-delete.

### 1.13 Storage (logo)
**Existe:** bucket público `tenant-logos` (2 MB; png/jpeg/webp) com policies por `tenant_id` na 1ª pasta (`mig/20261125120000:11-65`); upload do browser (`src/lib/tenant-logo.ts:80-98`), URL pública extraída por string `/object/public/…` (`:70-78`) — acoplada ao formato Supabase. A API nova precisa de endpoint de upload (MIME por magic bytes, 2 MB) e storage local em volume Docker.

### 1.14 Legado single-tenant (`/legacy-nails`)
`src/pages/Admin.tsx:17` `ADMIN_EMAIL='dona@juliananailsdesign.app'` hardcoded; se `admin_exists()` for `false` (`:29`) qualquer visitante vê "Crie sua senha" e faz `signUp` com esse e-mail (`:36`) -> **tomada do admin legado por quem chegar primeiro**; senha mínima 6 (`:60`). Tabelas legadas: `appointments`, `services`, `blocked_dates`, `business_settings`, `user_roles`, `professionals` e RPCs `book_appointment/find_my_appointment/reschedule_appointment/cancel_appointment/get_occupied_times/admin_exists` com `GRANT` a `anon` (`mig/20261110120200:19-69`). Rota exposta em `App.tsx:76`. **Não migrar** (seção 5).

---

## 2. Contrato REST proposto

### 2.1 Convenções
- Prefixo `/api/v1`. JSON UTF-8. Datas `YYYY-MM-DD`, horas `HH:MM`, timestamps ISO-8601 UTC. IDs UUID.
- Auth: `Authorization: Bearer <accessJWT>` (15 min). Refresh em cookie httpOnly `rt` (path `/api/v1/auth`, `SameSite=Lax`, `Secure` em prod). CORS com allowlist de origens (não `*`) + `credentials`.
- Erro (sempre): `{ "error": { "code": "SLOT_TAKEN", "message": "...", "details": {...opcional} } }`. `code` estável em `UPPER_SNAKE`, `message` pt-BR amigável. 5xx nunca vaza detalhes.
- Paginação (listas admin/master): query `page` (1..), `pageSize` (default 20, máx 100), `q`; resposta `{ "data": [...], "meta": { "page", "pageSize", "total" } }`. Listas pequenas e limitadas (serviços, profissionais) vêm sem paginação como `{ "data": [...] }`.
- Tabela de mapeamento dos erros SQL atuais (o front hoje exibe `error.message` cru, `SaasContext.tsx:~846`): `slug_already_exists`->409 `SLUG_TAKEN`; `invalid_tenant_data|invalid_input|invalid_slot|invalid_status|invalid_plan`->422 `VALIDATION_ERROR`/`INVALID_SLOT`; `subscription_required`->402 `SUBSCRIPTION_REQUIRED`; `slot_taken`->409 `SLOT_TAKEN`; `service_not_found|professional_not_found|appointment_not_found|tenant_not_found|user_not_found|not_found`->404; `too_late`->409 `TOO_LATE`; `not_master`->403 `FORBIDDEN`; `last_master|cannot_delete_self|cannot_delete_master`->409.
- Legenda de auth: **P** pública; **U** usuário logado; **O** owner do `:tenantId` (ou master); **M** master.

### 2.2 Auth (`/api/v1/auth`)
| Método | Path | Auth | Body | Resposta |
|---|---|---|---|---|
| POST | `/auth/register` | P | `{email, password(min 8), name}` | 202 `{status:"verification_sent"}` (sempre, existindo ou não o e-mail) |
| POST | `/auth/verify-email` | P | `{token}` | 200 `{accessToken, user}` + cookie refresh |
| POST | `/auth/resend-verification` | P | `{email}` | 202 |
| POST | `/auth/login` | P | `{email, password}` | 200 `{accessToken, expiresIn, user}` + cookie; 403 `EMAIL_NOT_VERIFIED` |
| POST | `/auth/refresh` | cookie | — | 200 `{accessToken}` (rotaciona refresh) |
| POST | `/auth/logout` | cookie | — | 204 (revoga refresh) |
| POST | `/auth/forgot-password` | P | `{email}` | 202 (sempre) |
| POST | `/auth/reset-password` | P | `{token, password}` | 204 (revoga todas as sessões) |
| POST | `/auth/change-password` | U | `{currentPassword, newPassword}` | 204 |
| GET | `/me` | U | — | `{user:{id,email,name,avatarUrl,emailVerified,provider,createdAt}, isMaster, memberships:[{tenantId,role}]}` (substitui `tenant_members`+`master_admins`+`profiles`, `AuthContext.tsx:148-201`) |
| PATCH | `/me` | U | `{fullName?, avatarUrl?}` | 200 `user` |

### 2.3 Tenants / onboarding / configuração
| Método | Path | Auth | Body | Resposta |
|---|---|---|---|---|
| GET | `/tenants/slug-available?slug=` | P | — | `{available:boolean}` (usa blocklist de slugs reservados) |
| POST | `/tenants` | U | `{name, slug, segment, phone, primaryColor, siteStyle, bookingMode, openTime, closeTime, openWeekdays[], lunchStart?, lunchEnd?, firstService:{name, price, durationMinutes, capacity}}` (equivale a `create_tenant_with_owner`, `Onboarding.tsx:272`) | 201 `{id, slug}`; 409 `SLUG_TAKEN`; 422 `VALIDATION_ERROR`; 409 `TENANT_LIMIT` |
| GET | `/tenants/mine` | U | — | `{data:[tenant+settings+billing resumido]}` (substitui `tenants`+`tenant_settings` de `SaasContext.tsx:225-226`) |
| GET | `/tenants/:tenantId` | O | — | tenant completo + settings + billing |
| PATCH | `/tenants/:tenantId` | O | whitelist `{name?, phone?, email?, logoUrl?, primaryColor?, siteStyle?, bio?, address?}` (`SaasContext.tsx:~518-536`) | 200 tenant; 402 se sem acesso |
| PUT | `/tenants/:tenantId/settings` | O | `{openTime, closeTime, lunchStart?, lunchEnd?, serviceMinutes, slotIntervalMinutes, openWeekdays[], bookingMode}` (CHECKs de `mig/20261110120400:44-71`) | 200 settings |
| POST | `/tenants/:tenantId/logo` | O | multipart `file` (png/jpeg/webp, <=2 MB) | 201 `{logoUrl}` |
| DELETE | `/tenants/:tenantId/logo` | O | — | 204 |

### 2.4 Catálogo (serviços / profissionais) — escrita exige acesso (`tenant_has_access`), leitura do dono não
| Método | Path | Auth | Body | Resposta |
|---|---|---|---|---|
| GET | `/tenants/:tenantId/services` | O | — | `{data:[service]}` |
| POST | `/tenants/:tenantId/services` | O | `{name, description?, durationMinutes, price, maxCapacity, active, sortOrder?}` | 201 service |
| PATCH | `/tenants/:tenantId/services/:serviceId` | O | parcial | 200 service |
| DELETE | `/tenants/:tenantId/services/:serviceId` | O | — | 204; 409 `SERVICE_IN_USE` se há agendamentos (FK `ON DELETE RESTRICT`, `mig/20261110120400:~118`; hoje há migration `20261127120000_delete_service_cascade.sql` — decidir regra: soft-delete `active=false` é mais seguro) |
| GET/POST | `/tenants/:tenantId/professionals` | O | `{name, role, phone?, avatarUrl?, active}` | list / 201 |
| PATCH/DELETE | `/tenants/:tenantId/professionals/:proId` | O | parcial / — | 200 / 204 (`professional_id` vira NULL nos agendamentos, `ON DELETE SET NULL`) |

### 2.5 Agenda do dono (scheduling)
| Método | Path | Auth | Body/Query | Resposta |
|---|---|---|---|---|
| GET | `/tenants/:tenantId/appointments` | O | `from`, `to` (default: hoje..+30d), `status`, `professionalId`, `page`, `pageSize` | paginado (substitui o `select *` ilimitado `SaasContext.tsx:229`) |
| PATCH | `/tenants/:tenantId/appointments/:appointmentId` | O | `{status?: active\|completed\|cancelled, date?, time?}` (equivale a `update_tenant_appointment`, `mig/20261120120000:580-714`) | 200; 409 `SLOT_TAKEN`; 422 `INVALID_SLOT` |
| GET | `/tenants/:tenantId/clients` | O | `q`, `page` | **opcional/adiar** (front não usa) |

### 2.6 Público (booking) — sem login, com rate limit
| Método | Path | Auth | Body/Query | Resposta |
|---|---|---|---|---|
| GET | `/public/tenants/:slug` | P | — | `{tenant, settings, services, professionals, canBook}` (`get_public_tenant_page`); 404 se não existe |
| GET | `/public/tenants/:slug/availability` | P | `date`, `serviceId`, `professionalId?` | modo hora: `{mode:"time", occupiedTimes:["09:00",…]}` ; modo dia: `{mode:"day", remaining:n}` |
| POST | `/public/tenants/:slug/appointments` | P | `{serviceId, professionalId?, name, phone, date, time?}` (servidor ignora preço/nome do serviço do cliente) | 201 `{id, manageToken, professionalName, date, time}`; 402 `SUBSCRIPTION_REQUIRED`; 409 `SLOT_TAKEN`; 429 |
| POST | `/public/tenants/:slug/appointments/lookup` | P | `{phone}` | `{data:[{id,serviceName,date,time}]}` (POST para não vazar telefone em URL/log; até 10 futuros) |
| POST | `/public/appointments/:id/cancel` | P | `{phone, manageToken?}` | 204; 409 `TOO_LATE` |
| POST | `/public/appointments/:id/reschedule` | P | `{phone, manageToken?, date, time?}` | 200 |

### 2.7 Billing
| Método | Path | Auth | Body | Resposta |
|---|---|---|---|---|
| GET | `/billing/plans` | P | — | `{data:[{id,name,priceCents,highlights}]}` (fonte única de preços; hoje duplicado front/back) |
| GET | `/tenants/:tenantId/billing` | O | — | `{plan, status, trialEndsAt, currentPeriodEnd, method, hasSubscription, accessAllowed}` |
| POST | `/tenants/:tenantId/billing/checkout` | O | `{plan, method:"CARD"\|"PIX", taxId?}` | 200 `{url, checkoutId, customerId, plan, method}` (substitui `functions.invoke('create-checkout')`, `src/lib/billing.ts:108`); 409 `ALREADY_SUBSCRIBED` |
| GET | `/tenants/:tenantId/invoices` | O | `page` | **opcional** |
| POST | `/webhooks/abacatepay` | assinatura+segredo | corpo **bruto** | 200 `{received, processed}` / 401 / 500 |
| POST | `/internal/jobs/billing/run` | `x-cron-secret` | — | `{expired, reminders, emailsSent, skipped}` (gatilho manual/externo; o agendamento normal é interno) |

### 2.8 Master (`/api/v1/master`, guard `isMaster`, tudo auditado)
| Método | Path | Body | Resposta |
|---|---|---|---|
| GET | `/master/accounts` | `page,pageSize,q,status` | paginado: tenant + owner + métricas (`master_list_accounts`) |
| GET | `/master/users` | `page,pageSize,q` | paginado (`master_list_users`) |
| PATCH | `/master/tenants/:tenantId/subscription` | `{plan, status, trialEndsAt?}` | 200 |
| PUT | `/master/tenants/:tenantId/owner` | `{email}` | 204 |
| DELETE | `/master/tenants/:tenantId` | — | 204 |
| PUT | `/master/users/:userId/master` | `{enabled}` | 204; 409 `LAST_MASTER` |
| DELETE | `/master/users/:userId` | — | 200 `{deletedTenants}`; 409 `CANNOT_DELETE_SELF/MASTER` |

---

## 3. Arquitetura de módulos

```
api/
  src/
    server.ts            # build do app, hooks, graceful shutdown
    config/              # env.ts (zod): DATABASE_URL, JWT_*, ABACATE_*, MAIL_*, APP_URL, MASTER_EMAILS, TZ
    errors/              # AppError(code,status,message), error handler -> {error:{code,message}}
    plugins/             # db (drizzle+postgres), auth (jwt + decorators requireUser/requireMaster/requireOwner),
                         # rate-limit, cors, cookie, multipart, mailer
    db/                  # schema.ts (drizzle, reaproveitar /drizzle/schema.ts), migrations/, seed.ts
    modules/
      auth/              # controller, service (hash, tokens, verify/reset), repository (users, refresh_tokens, email_tokens)
      tenants/           # onboarding (transação única), settings, logo, slug blocklist
      catalog/           # services, professionals
      scheduling/        # appointments (admin), engine de disponibilidade/conflito (porta de tenant_slot_conflict)
      booking-public/    # page, availability, book, lookup, cancel/reschedule + anti-abuso
      billing/           # abacate client, checkout, webhook, planos, reconciliação
      admin-master/      # accounts, users, subscription override, audit log
    jobs/                # scheduler.ts (node-cron), billing.job.ts (expire + reminders + reconcile)
  test/                  # vitest: scheduling engine, webhook (assinatura/idempotência), auth flows
```
Camadas por módulo: **controller** (rota Fastify + schema zod de entrada/saída, sem lógica) -> **service** (regras, transações, lança `AppError`) -> **repository** (única camada que fala com drizzle/SQL). Módulos só se conhecem via service (ex.: `booking-public` chama `scheduling.engine` e `billing.accessPolicy`).

### Regras hoje em SQL que **viram serviço** (e onde)
| Regra SQL atual | Módulo / serviço |
|---|---|
| `tenant_has_access` / `tenant_public_booking_enabled` (+ gap de `current_period_end`) | `billing/accessPolicy` (guard `requireAccess` + usado em booking) |
| `is_tenant_member`, `is_master`, `has_role` | plugin auth (`requireOwner(tenantId)`, `requireMaster`) |
| `create_tenant_with_owner` | `tenants/onboarding.service` (1 transação) |
| `get_public_tenant_page`, `get_tenant_occupied_slots`, `get_tenant_day_availability` | `booking-public` + `scheduling/availability` |
| `tenant_slot_conflict`, `book/change/update_tenant_appointment` | `scheduling/engine` (conflito puro, testável) + repository com `pg_advisory_xact_lock` ou `SELECT ... FOR UPDATE` **mantido no banco** (garantia de concorrência) |
| `find_tenant_appointments` | `booking-public/lookup` |
| `sync_tenant_client` (trigger) | trigger SQL pode ficar (barato) ou `clients.upsert` no service; corrigir sobrescrita de nome |
| `billing_apply_subscription_event` | `billing/webhook.service` (insert em `billing_events` + update numa transação; PK = idempotência) |
| `billing_expire_trials`, `billing_get_due_reminders`, `billing_mark_reminder_sent` | `jobs/billing.job` |
| `billing_set_customer` | `billing/checkout.service` |
| `master_*` (7 funções) | `admin-master/*` + tabela `audit_log` |
| `register_master_user` (trigger com e-mail fixo) | `MASTER_EMAILS` + seed/CLI |
| GRANT de colunas | DTOs zod com whitelist |

Manter no banco (DB constraint > código): CHECKs de `tenant_settings`/`tenants`/`tenant_services`, FKs compostas `(tenant_id, id)`, índices, `UNIQUE(billing_payment_id)`, PK de `billing_events`, locks transacionais de agendamento.

### Libs mínimas e justificativa
| Lib | Por quê |
|---|---|
| `fastify` + `@fastify/cors` + `@fastify/cookie` + `@fastify/rate-limit` + `@fastify/multipart` | Core pedido; rate-limit é requisito novo (1.11); multipart p/ logo; cookie p/ refresh |
| `zod` (+ `fastify-type-provider-zod`) | Uma fonte para validação, tipos e erros; substitui os CHECK-via-RPC do front |
| `drizzle-orm` + `postgres` (porsager) | Já existe `drizzle/schema.ts` e `drizzle.config.ts` no repo; SQL explícito para locks/transações |
| `jose` | JWT HS256/EdDSA, API moderna, sem deps; **não** `jsonwebtoken` (mais superfície e sem tipos nativos modernos) |
| `argon2` (fallback `bcryptjs` se build nativo atrapalhar o Docker) | Hash de senha; argon2id é o padrão atual; bcryptjs é puro JS e aceitável |
| `node-cron` (ou `setInterval` + advisory lock) | Dois horários por dia; basta. Sem BullMQ/Redis (YAGNI) |
| `nodemailer` | Um transporte SMTP serve Mailpit em dev e Resend/SMTP em prod; stub de console por flag |
| `pino` (nativo do Fastify) | Logs estruturados, redigir `authorization`, cookies e telefones |
| `vitest` | Testes do motor de agenda, webhook e auth |
Evitar: Prisma, NestJS, Redis, filas, Passport, class-validator, GraphQL.

---

## 4. Estratégia de auth sem Supabase

- **Senha:** `argon2id` (memória 19 MiB, t=2) ou `bcryptjs` custo 12. Política: mínimo 8 (igual ao front), máx 128; bloquear lista curta de senhas comuns.
- **Access token:** JWT 15 min assinado com `jose`, claims `{sub, email, mst?:boolean}`. **Não** colocar memberships no token (mudam); resolver `memberships`/`isMaster` por request no guard (1 query indexada) ou cache curto.
- **Refresh token:** string aleatória 256 bits, guardada **hasheada** (sha256) em `refresh_tokens(id,user_id,token_hash,family_id,expires_at,revoked_at,replaced_by,user_agent,ip)`; cookie `httpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`; **rotação a cada uso + detecção de reuso** (reuso revoga a família); validade 30 dias. Em troca de senha/reset: revogar todas as famílias. Front mantém o access token **em memória** (não `localStorage`) e chama `/auth/refresh` no boot — elimina o risco do `brokeredPreviewStorage`.
- **CSRF:** como o refresh vai em cookie, `SameSite=Lax` + endpoints de refresh/logout só `POST` + checar `Origin` contra allowlist. Demais rotas usam Bearer (imune a CSRF).
- **Confirmação de e-mail e reset:** tabela `email_tokens(id,user_id,type verify|reset,token_hash,expires_at,used_at)`; token aleatório 256 bits, uso único, validade 24 h (verify) / 1 h (reset). Link do e-mail aponta para o **front** (`APP_URL/auth/callback?token=…&type=verify` e `/login?mode=recovery&token=…`) para reaproveitar `AuthCallback.tsx`/`LoginPage.tsx` quase sem mudanças de rota. Login recusa não verificado com `EMAIL_NOT_VERIFIED`. `register`/`forgot`/`resend` respondem sempre 202 (sem enumeração) e têm rate limit por IP+e-mail.
- **Envio de e-mail:** interface `Mailer.send({to,subject,html})` com 3 drivers por env `MAIL_DRIVER=console|smtp`: `console` (loga o link clicável — modo dev padrão), `smtp` (Mailpit `localhost:1025` no docker-compose; Resend SMTP em prod). O cron de lembretes usa o mesmo `Mailer` (substitui chamada direta ao Resend em `fn/billing-cron/index.ts:145-157`).
- **Tabelas:** `users(id, email citext unique, password_hash null, name, avatar_url, email_verified_at, created_at)`; manter `profiles` fundido em `users` (YAGNI: o trigger `sync_user_profile` existia só para espelhar `auth.users`). `master_admins` fica (ou coluna `users.is_master`; manter tabela facilita auditoria). Tirar `user_roles`/`app_role`.
- **Roles:** `owner` (via `tenant_members`) e `master`. Ignorar `manager/staff` na API v1 (manter no schema por compatibilidade, sem endpoints).
- **Google OAuth — recomendação: deixar FORA da fase 1.** Razões: exige redirect URI/Google Cloud do ambiente, não é necessário para o MVP local, ninguém depende dele para operar (default `enabled=false` em `config.toml`; README o trata como opcional, `README.md:206-227`). Preparar o terreno sem custo: coluna `users.password_hash` nullable e tabela `auth_identities(user_id, provider, provider_user_id)` **criada vazia só se** for implementar depois; esconder o botão "Entrar com Google" atrás de `VITE_ENABLE_GOOGLE`. Se for implementado (fase 2): `arctic` ou `openid-client`, Authorization Code + PKCE no servidor, `state` assinado, vincular a conta existente **somente** se `email_verified` do Google e já existir usuário verificado.
- **Migração de usuários existentes:** o hash do GoTrue é bcrypt (`$2a$`/`$2b$`) em `auth.users.encrypted_password` -> importável direto e verificável com `bcryptjs`/`argon2` com fallback "verifica bcrypt e rehash para argon2 no 1º login". Usuários Google (`raw_app_meta_data.provider`) ficam sem senha: exigir "Esqueci a senha" ou reativar Google. Usuários confirmados pela janela de auto-confirm (1.1) devem ser reconfirmados.
- **Master:** criar via `npm run create-master -- email` ou `MASTER_EMAILS` no seed; nunca por trigger por e-mail em migration.

---

## 5. Riscos e o que NÃO migrar (YAGNI)

### Riscos (priorizados)
1. **Segredos expostos:** `.env` no histórico git (`git log -- .env`: `1aa2c56`, `0911a9e`; apagado em `73b9e68`) e `docs/ABACATE_PAY.md:119-123` cita service-role key e token Cloudflare expostos. Ação: tratar como comprometidos (rotacionar tudo), considerar `git filter-repo`; não reaproveitar nenhuma chave no stack novo.
2. **Bug de plano no webhook** (`plan='basic'` fixo, `mig/20261119120000:144,160`): corrigir na reimplementação (ler `metadata.plan`/produto e persistir; validar contra `PLAN_PRICES`) e **reprocessar** assinaturas ativas existentes.
3. **Anti-abuso de agendamento público inexistente** (1.11): é requisito novo; sem ele a API aberta (agora sem a proteção de borda do Supabase) fica exposta a spam e enumeração por telefone.
4. **Perda de garantias ao sair do RLS:** qualquer endpoint esquecido sem guard vira vazamento cross-tenant. Mitigar com: guard `requireOwner(tenantId)` obrigatório no router de `/tenants/:tenantId/*` (hook `preHandler` no prefixo), teste automatizado "usuário A não lê tenant B" para **cada** endpoint, e `tenant_id` sempre na cláusula WHERE do repository.
5. **Concorrência de reservas:** manter `pg_advisory_xact_lock(hashtext(tenant:data))` (`booking_mode.sql:332`, `:402`) dentro da transação do repository e teste de corrida (N requisições para o mesmo slot -> 1 vence).
6. **Webhook:** (a) corrigir ordem/reconciliação; (b) loga evento mesmo sem tenant; (c) guardar chave pública em env; (d) manter body bruto (`addContentTypeParser` com `parseAs:'string'` apenas nessa rota); (e) responder 2xx rápido e idempotente.
7. **Cobrança dupla** (`create-checkout` sem checar assinatura existente) e `canceled/past_due` sem período pago (1.7): decidir regra de produto antes de portar `tenant_has_access`.
8. **Cron duplicado** (sem lock) e dependência de dois hosts (Worker + Supabase) — consolidar em 1 job in-process com `pg_try_advisory_lock`; se escalar para >1 instância da API, o lock já resolve.
9. **Trial farming** (sem limite de tenants/usuário) e **slugs reservados** (1.5).
10. **Datas/fuso:** `America/Sao_Paulo` hardcoded; centralizar em `config.TZ` e usar `date-fns-tz`/`Intl` em um único módulo; todos os testes de agenda com relógio injetável.
11. **LGPD:** telefones/nome de clientes finais em texto puro e `master_delete_user` apaga sem trilha; logs não podem conter telefone (redact no pino). Definir retenção só se for exigência.
12. **Migração de dados:** exportar `auth.users` (+identities), `profiles`, `tenant_*`; ids UUID devem ser preservados (slugs/links públicos e `externalId` no AbacatePay referenciam `tenant.id`); desligar webhook durante o corte e reprocessar pendentes.

### O que NÃO migrar
- **Todo o legado single-tenant:** `Admin.tsx`, `Index.tsx` (`/legacy-nails`, `App.tsx:76`), `AppointmentsTab`, `RescheduleDialog`, `ScheduleButton`, `ClientForm`, `DateSelector`, `use-available-times`, `use-business-settings`; tabelas `appointments`, `services`, `blocked_dates`, `business_settings`, `professionals` (legada, a ativa é `tenant_professionals`), `user_roles`/`app_role`; RPCs `book_appointment`, `find_my_appointment`, `reschedule_appointment`, `cancel_appointment`, `get_occupied_times`, `admin_exists`, `has_role`; trigger `grant_first_admin`; ADMIN_EMAIL hardcoded. (Confirmar com o dono do produto que Laryssa Nails não usa mais essa rota; se usa, migrar como um tenant normal.)
- `auto_confirm_new_user` (já revogado), `apply_all.sql`, `apply_hosted_pending.sql`, `aplicar_hosted.sh`, `supabase/config.toml`, Edge Functions e `_shared/cron-auth.ts` (código morto Lovable).
- Worker Cloudflare de cron (`workers/billing-cron.ts`) e o bucket/policies de Storage (virar disco/volume).
- `profiles` como tabela separada (funde em `users`), triggers em `auth.users`, `SECURITY DEFINER` e GRANTs/RLS.
- `tenant_clients` UI/endpoint, `invoices` UI/endpoint, `billing_events` leitura master: o front não usa — **migrar as tabelas e escrita (webhook)**, adiar leitura.
- `manager`/`staff`, multi-profissional por convite, OTP/CAPTCHA, filas (Redis/BullMQ), OAuth Google (fase 1), GraphQL, tempo real (Supabase Realtime não é usado: `grep` em `src/` sem `.channel(`).
- Seed `demo@agendou.dev / demo1234` (`supabase/seed.sql:1-30`) só em ambiente dev (flag `SEED_DEMO=true`), nunca em produção.

### Dependências para outros agentes (front/infra)
- Front: trocar `src/integrations/supabase/client.ts` por cliente HTTP com refresh em memória; reescrever `AuthContext` (`loadOwnedTenants` -> `/me`) e `SaasContext` (carregar agenda por janela, não `select *`); mapear códigos de erro (hoje o front compara trechos de `error.message`, `Onboarding.tsx:~284`).
- Infra: `docker-compose` com `postgres`, `api`, `mailpit` (SMTP 1025 / UI 8025); volume para uploads de logo; `.env.example` novo (`DATABASE_URL`, `JWT_SECRET`, `APP_URL`, `CORS_ORIGINS`, `MAIL_*`, `ABACATE_API_KEY`, `ABACATE_WEBHOOK_SECRET`, `ABACATE_WEBHOOK_PUBLIC_KEY`, `ABACATE_PRODUCT_*`, `MASTER_EMAILS`, `CRON_SECRET`).
