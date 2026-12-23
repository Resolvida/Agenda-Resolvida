# Análise 2 - Banco de dados (Supabase -> PostgreSQL puro + API Node)

Escopo: somente análise. Nenhum código do projeto foi alterado. `.env` não foi lido.

Convenção de referências: `mNN:linha` = arquivo em `supabase/migrations/` (numeração abaixo), linha do arquivo.

| Id | Arquivo |
|----|---------|
| m00 | 20261110120000_initial.sql |
| m01 | 20261110120100_business_settings.sql |
| m02 | 20261110120200_appointments.sql |
| m03 | 20261110120300_multi_tenant.sql |
| m04 | 20261110120400_real_tenant_accounts.sql |
| m05 | 20261110120500_tenant_clients.sql |
| m06 | 20261110120600_booking_rules.sql |
| m07 | 20261112120000_auto_confirm_users.sql (anulada por m15) |
| m08 | 20261112130000_master_admin.sql |
| m09 | 20261113120000_master_delete_user.sql |
| m10 | 20261119120000_billing_abacatepay.sql |
| m11 | 20261120120000_booking_mode.sql |
| m12 | 20261125120000_tenant_logo.sql |
| m13 | 20261127120000_delete_service_cascade.sql |
| m14 | 20261206120000_profiles.sql |
| m15 | 20261206120100_require_email_confirmation.sql |

---------------------------------------------------------------------------

## 0. Estado dos artefatos de banco (o que é fonte de verdade)

- `supabase/migrations/*` (16 arquivos) é a única fonte real do schema.
- `drizzle/schema.ts` está vazio (`// auto-generated and intentionally left blank`, 1 linha). `drizzle/migrations/0000..0004` são cópias idênticas de m00..m04 (diff confirmou 0004 == m04). `_journal.json` só lista até 0004 e os `meta/*_snapshot.json` têm `"tables": {}`. Ou seja, o drizzle atual NÃO descreve o schema e não conhece m05..m15. `drizzle.config.ts:7-9` usa `LOVABLE_DB_MIGRATION_URL` (herança Lovable). `package.json:75-76` já tem `drizzle-kit`/`drizzle-orm` ("0.x") e `postgres ^4.1.0` (linha 83).
- `supabase/apply_all.sql` (3213 linhas) = concatenação de m00..m06, m08, m09, m11, m12, m13, m14, m15. NÃO inclui m10 (billing: sem `billing_events`/`invoices`/RPCs `billing_*`) e omite m07 (correto, foi revogada). Está defasada em relação às migrations.
- `supabase/apply_hosted_pending.sql` (707 linhas) = só m08, m14, m15 (patch pontual para o projeto hospedado). Não tem m09, m10, m11. Descartável.
- `supabase/seed.sql` (121 linhas) insere direto em `auth.users`/`auth.identities` (linhas 14-45, senha `demo1234` via `crypt`), tenant `demo-studio` (50-61), 3 serviços (82-92), 1 profissional (94-102), 2 agendamentos (108-121). Depende de esquema `auth` do GoTrue: precisa ser reescrito.
- `supabase/config.toml`: parâmetros de auth que a API deve replicar: `minimum_password_length = 6` (l.191), `enable_confirmations = true` (l.240), `jwt_expiry = 3600` (l.174), refresh token rotation com `reuse_interval = 10` (l.180-183), Google OAuth `enabled = false` local (l.373-374), `site_url http://localhost:5173`.
- `src/integrations/supabase/types.ts` (695 linhas) está desatualizado: tem `appointments`, `blocked_dates`, `business_settings`, `services`, `user_roles`, `app_role`, `has_role`, `book_appointment`... mas não tem `tenant_clients`, `invoices`, `billing_events`, `is_master`, `master_delete_*`, `billing_*` (ver lista de Functions nas linhas 411-562).
- `docs/EXECUCAO_LOCAL_POSTGRES.md:1-20`: afirma que "Postgres local" significa stack Supabase completa (GoTrue + PostgREST); ficará obsoleto. `docs/ABACATE_PAY.md` descreve o billing (seções 1 e 4-5 referenciam migration e Edge Functions Supabase). `docs/MODOS_DE_AGENDAMENTO.md` documenta o sentinela `time='00:00'` do modo dia.

---------------------------------------------------------------------------

## 1. Schema FINAL efetivo (após aplicar m00..m15)

### 1.1 Extensões/Enums/Schemas externos usados
- Enum `public.app_role = ('admin')` (m00:1). Único enum do banco; todo o resto é `text + CHECK`.
- Dependências Supabase: schema `auth` (`auth.users`, `auth.identities`, `auth.uid()`, `auth.jwt()`), `storage.buckets/objects` (m12), roles `anon`/`authenticated`/`service_role`/`supabase_auth_admin`, schema `extensions` (seed). Nenhuma extensão além de `pgcrypto` (seed). `pg_advisory_xact_lock` e `generate_series` são nativos.

### 1.2 Tabelas ATIVAS (modelo SaaS multi-tenant)

**tenants** (m03:129-144 + m04:3-42 + m10:12-37)
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK default gen_random_uuid() | |
| slug | text NOT NULL UNIQUE | sem CHECK de formato na tabela; regex `^[a-z0-9]+(-[a-z0-9]+)*$` só na RPC (m11:75) |
| name | text NOT NULL | |
| segment | text NOT NULL default 'salon' CHECK in (salon,barbershop,gym,clinic,services) | |
| phone | text NOT NULL | só dígitos (limpo pela RPC) |
| email | text null | copiado de `auth.jwt()->>'email'` na criação (m11:110) |
| logo_url | text null | URL pública do bucket `tenant-logos` |
| primary_color | text default '#ec4899' | sem CHECK (regex só na RPC) |
| bio, address | text null | |
| plan | text NOT NULL default 'trial' CHECK in (trial,basic,pro,enterprise) | |
| trial_ends_at | timestamptz NOT NULL default now()+5 days | |
| trial_started_at | timestamptz NOT NULL default now() | m04:3,17-18 |
| site_style | text NOT NULL default 'warm' CHECK in (clean,warm,bold) | |
| subscription_status | text NOT NULL default 'trial' CHECK in (trial,active,expired,past_due,canceled) | |
| billing_customer_id, billing_subscription_id, billing_checkout_id, billing_tax_id | text null | m10:13-16 (tax_id = CPF/CNPJ em texto claro) |
| billing_method | text null CHECK in ('CARD','PIX') | |
| current_period_end | timestamptz null | |
| billing_reminder_stage | integer NOT NULL default 0 | 0..3 |
| billing_updated_at | timestamptz null | |
| created_at, updated_at | timestamptz NOT NULL default now() | updated_at é atualizado "à mão" (sem trigger) |
Índices: apenas PK e UNIQUE(slug). RLS: ver 1.6.

**tenant_members** (m03:150-157)
id uuid PK; tenant_id uuid FK tenants ON DELETE CASCADE; user_id uuid FK auth.users ON DELETE CASCADE; role text default 'owner' CHECK in (owner,manager,staff); created_at; UNIQUE(tenant_id,user_id). Sem índice por `user_id` (usado por `is_tenant_member`, AuthContext e create-checkout).

**tenant_settings** (m04:44-71, m11:9-21) - 1:1 com tenant
tenant_id uuid PK/FK CASCADE; open_time text '09:00'; close_time text '18:00'; lunch_start/lunch_end text null; service_minutes int default 60 CHECK 5..720; slot_interval_minutes int default 30 CHECK 5..720; open_weekdays int[] default {1..6} CHECK (nonvazio, subconjunto de 0..6); updated_at; booking_mode text NOT NULL default 'time' CHECK in (time,day).
CHECKs: regex `HH:MM` em open/close/lunch, `close_time > open_time`, almoço ambos nulos ou ambos preenchidos com `lunch_end > lunch_start`, `lunch_start >= open_time`, `lunch_end <= close_time` (comparação textual lexicográfica).

**tenant_services** (m04:73-87)
id uuid PK; tenant_id FK CASCADE; name text CHECK len(trim) 1..100; description text; duration_minutes int CHECK 5..720; price numeric(10,2) default 0 CHECK >=0; max_capacity int default 1 CHECK 1..500; active bool default true; sort_order int default 0; created_at; UNIQUE(tenant_id,id). Índice `tenant_services_active_idx (tenant_id, active, sort_order)`.

**tenant_professionals** (m04:89-101)
id uuid PK; tenant_id FK CASCADE; name text CHECK 1..100; role text default 'Profissional'; phone; avatar_url; active bool default true; created_at; UNIQUE(tenant_id,id). Índice `(tenant_id, active)`.

**tenant_appointments** (m04:103-132, m13:132-136)
id uuid PK; tenant_id FK CASCADE; service_id uuid NOT NULL; professional_id uuid null; service_name text NOT NULL; professional_name text null; client_name text CHECK len(trim) 2..100; phone text NOT NULL (sem CHECK); date date NOT NULL; time text NOT NULL CHECK regex HH:MM; status text default 'active' CHECK in (active,completed,cancelled); price numeric(10,2) default 0 CHECK >=0; created_at.
FKs: `tenant_appointments_service_fk (tenant_id,service_id) -> tenant_services(tenant_id,id) ON DELETE CASCADE` (m13; era RESTRICT em m04:117-118); `tenant_appointments_professional_fk (tenant_id,professional_id) -> tenant_professionals(tenant_id,id) ON DELETE SET NULL (professional_id)` (m04:124-127, sintaxe PG15+).
Índices: `(tenant_id, date, time)` (m04:128); `(tenant_id, phone, date) WHERE status='active'` (m04:130-132). SEM unique/exclusion de horário (o único `appointments_unique_active_slot` foi dropado em m03:199).
Trigger: `tenant_appointments_sync_client AFTER INSERT` -> `sync_tenant_client()` (m05:70-74).

**tenant_clients** (m05:7-21)
id uuid PK; tenant_id FK CASCADE; name text CHECK 2..100; phone text CHECK 10..15 dígitos; email; notes; first_seen_at/last_seen_at timestamptz; total_appointments int default 0 CHECK >=0; UNIQUE(tenant_id,phone); índice (tenant_id,name). Populada só por trigger a partir de agendamentos ativos; o front não lê esta tabela (grep em `src/`: nenhuma ocorrência fora de types).

**master_admins** (m08:21-25): user_id uuid PK FK auth.users CASCADE; note; created_at.

**profiles** (m14:149-158): id uuid PK FK auth.users CASCADE; email; full_name; avatar_url; provider text default 'email'; email_verified bool default false; created_at; updated_at. Lida por `src/contexts/AuthContext.tsx:167`.

**billing_events** (m10:41-53): id text PK (id do log AbacatePay, idempotência); event_type; tenant_id FK CASCADE null; subscription_id; checkout_id; payload jsonb; created_at; processed_at; índice (tenant_id).

**invoices** (m10:68-81): id uuid PK; tenant_id FK CASCADE NOT NULL; billing_payment_id text UNIQUE; billing_subscription_id; amount_cents int CHECK >=0; status text NOT NULL (sem CHECK; sempre 'PAID'); method; paid_at; created_at; índice (tenant_id).

### 1.3 Tabelas LEGADAS / duplicadas (mono-tenant original)

| Legada | Equivalente atual | Criada/alterada | Usada pelo front? |
|---|---|---|---|
| `services` (id, name, active, sort_order, created_at + tenant_id, duration_minutes, price, max_capacity nulos/defaults) | `tenant_services` | m00:22; m03:180-184 | SIM, só no fluxo `/legacy-nails`: `src/components/ClientForm.tsx:15`; e em `src/pages/Admin.tsx:131-149` (página NÃO roteada) |
| `appointments` (client_name, phone, service text, date, time text, status text, + tenant_id/professional_id/service_id/price) | `tenant_appointments` | m02:55-71; m03:192-196 | SIM só legacy: `AppointmentsTab.tsx:17,37,45` e RPCs `book_appointment` (`ScheduleButton.tsx:54`), `find_my_appointment`/`reschedule_appointment`/`cancel_appointment` (`RescheduleDialog.tsx:32,48,62`), `get_occupied_times` (`use-available-times.ts:15`) |
| `business_settings` (id=1 singleton; id check removido em m03:187; + tenant_id) | `tenant_settings` | m01; m03:186-189 | SIM só legacy: `use-business-settings.ts:8`, `Admin.tsx:72,78` |
| `blocked_dates` (date UNIQUE) | NENHUM (feriados por tenant não existem no modelo novo) | m00:30 | SIM legacy: `DateSelector.tsx:17`, `Admin.tsx:132,155,158` |
| `professionals` | `tenant_professionals` | m03:164-173; policies legadas em m04:253-262 | NÃO (nenhuma referência em `src/` nem `supabase/functions`) |
| `user_roles` + enum `app_role` + `has_role()` + `admin_exists()` + trigger `grant_first_admin` | `master_admins` / `tenant_members` | m00:1-20 | SÓ `Admin.tsx:29,235-237` (não roteada). Master RPCs ainda gravam `user_roles` (m08:380) |
| `profiles` | derivável de `users` própria | m14 | SIM (AuthContext) - vira coluna de `users` |

Roteamento (`src/App.tsx`): `/legacy-nails -> Index` (usa SchedulingForm e componentes legados, linha 76); `src/pages/Admin.tsx` não é importado em nenhum lugar (grep) = código morto, e fixa `ADMIN_EMAIL` para signUp/signIn (Admin.tsx:36-37). O m04 NÃO migra dados das tabelas legadas para as `tenant_*` (não há INSERT ... SELECT), então são ilhas independentes. Recomendação: descartar todas as legadas e a rota `/legacy-nails` (a decisão de produto fica com o time; se `/legacy-nails` precisa viver, seria reimplementada sobre o modelo novo).

### 1.4 Triggers (finais)
| Trigger | Tabela | Evento | Função | Efeito |
|---|---|---|---|---|
| on_auth_user_created_admin | auth.users | AFTER INSERT | grant_first_admin (m00:10-17) | primeiro usuário da base vira `user_roles.admin` (legado) |
| on_auth_user_created_master | auth.users | AFTER INSERT OR UPDATE OF email_confirmed_at | register_master_user (m15:288-330) | se e-mail (hardcoded na função) estiver confirmado -> insere em `master_admins` + `user_roles` |
| on_auth_user_profile_sync | auth.users | AFTER INSERT OR UPDATE OF email_confirmed_at, email, raw_user_meta_data | sync_user_profile (m14:188-243) | upsert em `profiles` |
| tenant_appointments_sync_client | tenant_appointments | AFTER INSERT | sync_tenant_client (m05:42-74) | upsert em `tenant_clients` |
| (removido) on_auth_user_created_auto_confirm | auth.users | | auto_confirm_new_user | dropado em m15:282-283 |
Não existe trigger de `updated_at` em nenhuma tabela.

### 1.5 Storage
Bucket público `tenant-logos` (2 MiB, png/jpeg/webp) em `storage.buckets` (m12:8-19). Policies em `storage.objects`: leitura pública; INSERT/UPDATE/DELETE só se a 1ª pasta do path for uuid de tenant em que o usuário é membro com acesso (m12:22-66). Cliente: `src/lib/tenant-logo.ts:85-103`. A API precisará de upload/serviço de arquivos próprio (disco/MinIO/S3) com a mesma regra (membro do tenant + `tenant_has_access`, <= 2 MiB, mimes permitidos).

### 1.6 RLS / grants efetivos (o que o front faz DIRETO no banco hoje; vira endpoints da API)
Todas as policies de escrita usam `is_tenant_member(tenant_id) AND tenant_has_access(tenant_id)` (membro + assinatura vigente); leituras de membros só exigem `is_tenant_member` (continuam funcionando com trial vencido).
| Tabela | anon | authenticated (não-master) | master |
|---|---|---|---|
| tenants | nada | SELECT dos próprios; UPDATE só colunas `name, phone, email, logo_url, primary_color, site_style, bio, address` (m04:270-271) - plan/status/billing/slug NÃO atualizáveis | via `is_tenant_member` bypass: lê todos; mesmo UPDATE de colunas |
| tenant_members | nada | SELECT onde user_id=uid | ALL (m08:114-125) |
| tenant_settings | nada | SELECT membro; INSERT/UPDATE/DELETE membro+acesso (`upsert` em SaasContext.tsx:501) | idem via bypass |
| tenant_services | SELECT `active AND public_booking_enabled` (m04:230-232) | SELECT membro; ALL membro+acesso | idem |
| tenant_professionals | nada | SELECT membro; ALL membro+acesso | idem |
| tenant_appointments | nada | SELECT membro; escrita só via RPC | ALL direto (m08:134-140) |
| tenant_clients | nada | SELECT/UPDATE(name, phone, email, notes) membro | INSERT/DELETE/ALL (m08:143-149) |
| master_admins / profiles / invoices / billing_events | nada | master_admins: SELECT próprio; profiles: SELECT próprio + UPDATE(full_name, avatar_url); invoices: SELECT membro ou master; billing_events: SELECT master | - |

---------------------------------------------------------------------------

## 2. Catálogo de funções SQL/RPC (versão FINAL) e regras a reimplementar na API

Legenda de chamador: [F]=front (`supabase.rpc`), [E]=Edge Function/Worker, [T]=trigger, [L]=legado. "Erro" = `RAISE EXCEPTION` code (hoje o front lê `error.message`; mapear para HTTP: 400 validação, 401 sem auth, 402/403 `subscription_required`, 404 not found, 409 `slot_taken`/`slug_already_exists`).

Constantes e premissas globais (hoje espalhadas em ~10 funções, precisam virar config):
- Fuso: `America/Sao_Paulo` fixo em todas as funções tenant (m04, m06, m11); o legado usa `America/Maceio` (m02:82,96,106). "Agora" = `statement_timestamp()` convertido para hora local sem fuso (timestamp). Na API: usar timezone por tenant (ou constante) e comparar sempre no mesmo fuso.
- Trial: 5 dias (`interval '5 days'`, m04:342, m11:111, m10:149).
- Janela de alteração/cancelamento pelo cliente: >= 2 horas antes do início (modo horário) ou até o dia anterior (modo dia).
- Telefone: normalizado com `regexp_replace(phone,'\D','','g')`; validação 10..15 dígitos (booking) ou `< 10` (criação do tenant, sem limite superior).
- Horário `HH:MM` regex `^([01][0-9]|2[0-3]):[0-5][0-9]$`.
- Dia da semana: `extract(dow)` 0=domingo..6=sábado; `open_weekdays` usa esta convenção.

### 2.1 Autorização / acesso

**is_master()** (m08:40-50) [F via create-checkout, E, policies]. Verdadeiro se `auth.uid()` está em `master_admins`. API: flag no usuário autenticado (`users.platform_role='master'`).

**is_tenant_member(tenant_id)** (m08:61-73). Verdadeiro se master OU existe linha em `tenant_members` (QUALQUER role: owner/manager/staff têm o mesmo poder, as roles não diferenciam permissões). Regra API: middleware `requireTenantMember(tenantId)`; master passa em tudo. Nota: AuthContext só considera memberships com `role='owner'` (AuthContext.tsx:151-155) e create-checkout exige owner (create-checkout/index.ts:103-117); logo manager/staff, hoje, nem aparecem no front.

**tenant_has_access(tenant_id)** (m08:75-92). Verdadeiro se master OU tenant com `subscription_status='active'` OU (`'trial'` e `trial_ends_at > now`). `past_due`, `canceled`, `expired` => sem acesso. NÃO consulta `current_period_end` (um tenant `canceled` com período pago em aberto perde acesso na hora; um `active` nunca expira por data sem webhook). Usada para bloquear ESCRITAS do painel (settings, serviços, profissionais, update de agendamento, logo) e para habilitar booking público.

**tenant_public_booking_enabled(tenant_id)** (m04:176-184) = `tenant_has_access`. Chamável por anon. Atenção: como `tenant_has_access` tem bypass de master, um master autenticado vê "can_book=true" mesmo com trial expirado. Na API, separar `hasActiveSubscription(tenant)` (sem bypass) para rotas públicas.

**has_role(user, role)** (m08:94-106), **admin_exists()** (m00:19), **grant_first_admin** (m00:10): legado do admin único; só `Admin.tsx` (morto). Não portar.

### 2.2 Onboarding / página pública

**create_tenant_with_owner(...16 args, _booking_mode default 'time')** (m11:31-150) [F: `Onboarding.tsx:272`]. Autenticado (exige `auth.uid()`, senão `authentication_required`). Regras:
1. `_booking_mode` default 'time'. Se 'day': força `open_time='00:00'`, `close_time='23:59'`, sem almoço.
2. Validação (qualquer falha => `invalid_tenant_data`): nome trim 2..100; slug `^[a-z0-9]+(-[a-z0-9]+)*$`; segmento in 5 valores; telefone limpo >= 10 dígitos; cor `#RRGGBB`; site_style in (clean,warm,bold); booking_mode in (time,day); open/close HH:MM e `close > open`; almoço: ambos nulos ou ambos válidos, `lunch_end > lunch_start`, dentro do expediente; `open_weekdays` não vazio e subconjunto de 0..6; serviço: nome 1..100, duração 5..720, preço >= 0, capacidade 1..500.
3. Insere tenant (`plan='trial'`, `subscription_status='trial'`, `trial_started_at=now`, `trial_ends_at=now+5d`, e-mail = e-mail do JWT, telefone limpo). Slug duplicado => `slug_already_exists` (ON CONFLICT DO NOTHING).
4. Insere `tenant_members(owner)` para o usuário.
5. Insere `tenant_settings` com `service_minutes = slot_interval_minutes = duração do serviço` (a grade nasce com passo igual à duração), `open_weekdays`, `booking_mode`; se segmento 'gym' zera o almoço.
6. Cria o 1º serviço (`sort_order=1`).
7. Cria 1 profissional padrão: nome = primeira palavra do nome do negócio (ou 'Atendimento Principal'), role = 'Coach Responsável' (gym) / 'Barbeiro' (barbershop) / 'Especialista', telefone do negócio.
Tudo em uma transação. Lacunas: sem limite de tenants por usuário (cada novo tenant ganha novo trial de 5 dias = abuso); sem lista de slugs reservados, mas `/:slug` (App.tsx:80) colide com rotas fixas (`login`, `onboarding`, `admin`, `planos`...); não exige e-mail verificado na função (exigido só pelo login). A API deve: exigir `email_verified_at`, aplicar o limite/anti-abuso desejado, reservar slugs e validar tudo com um schema (zod).

**get_public_tenant_page(slug)** (m12:68-103) [F: SaasContext.tsx:373], anon. Entrada `lower(trim(slug))`. Retorna JSON `{tenant:{id,slug,name,segment,phone,logo_url,primary_color,site_style,bio,address,created_at}, settings:(todas as colunas de tenant_settings), services:(ativos, sem tenant_id, por sort_order), professionals:(ativos: id,tenant_id,name,role,avatar_url,active; por name), can_book}`. INNER JOIN com `tenant_settings` (tenant sem settings = 404). Não filtra por assinatura: página sempre visível, `can_book` indica se pode agendar. Não expõe e-mail/billing. Não retorna nada se slug não existe (NULL). API: `GET /public/tenants/:slug`.

### 2.3 Disponibilidade e booking (núcleo de negócio)

**tenant_slot_conflict(tenant, date, time, service, professional?, exclude_id?)** (m06:13-72) [interna]. Detecta conflito por INTERVALO:
- Intervalo candidato = `[time, time+duração do serviço)`.
- Considera os agendamentos `status='active'` do tenant naquela data (menos `exclude_id`), cada um com intervalo `[time_a, time_a + duração ATUAL do serviço de a)` (usa a duração corrente do serviço, não um snapshot; mudar a duração de um serviço altera retroativamente conflitos).
- Sobreposição estrita: `cand.start < a.end AND a.start < cand.end`.
- Resultado por caso:
  - Serviço com `max_capacity > 1` (turma): conflita se (nº de sobrepostos do MESMO serviço e MESMO horário de início) >= capacidade, OU existe sobreposto que NÃO seja (mesmo serviço e mesmo início). Ou seja, turma ocupa o recurso: nada de outro serviço/horário pode sobrepor. Profissional é ignorado.
  - `max_capacity = 1` com profissional informado: conflita se algum sobreposto tem esse `professional_id`.
  - `max_capacity = 1` sem profissional e tenant com profissionais ativos (>0): conflita se `count(DISTINCT professional_id)` dos sobrepostos (não nulos) >= nº de profissionais ativos.
  - Sem profissionais ativos: conflita se existir qualquer sobreposto.
- Quirks a decidir (bugs do legado): profissionais inativos com agendamento sobreposto contam no DISTINCT (superestima ocupação); agendamentos com `professional_id` NULL (profissional removido) não contam no cenário "qualquer profissional"; aritmética `time + interval` dá wrap após 24h; serviço inexistente => `duration NULL` => sem conflito.

**get_tenant_occupied_slots(tenant, date, service, professional?)** (m11:155-220) [F: SaasContext.tsx:766]. anon. Retorna `text[]` de horários BLOQUEADOS (apesar do nome "ocupados"), para a grade do dia:
1. `subscription_required` se booking público desabilitado; `service_not_found` se serviço inativo/de outro tenant; `professional_not_found` se informado e inativo/de outro tenant; `tenant_not_found` sem settings.
2. Modo 'day' => `[]`. Dia da semana fora de `open_weekdays` => `[]` (front deve tratar dia fechado).
3. Gera a grade `open_time .. close_time - duração` com passo `max(5, slot_interval_minutes)`; descarta slots cujo intervalo toca o almoço (`start < lunch_end AND end > lunch_start`); para cada slot restante chama `tenant_slot_conflict`; retorna os que conflitam.
Não considera horários passados (o front filtra; o booking rejeita) nem `blocked_dates`. API: `GET /public/tenants/:id/availability?date&serviceId&professionalId` idealmente devolver slots LIVRES já filtrados (passado, almoço, conflito).

**get_tenant_day_availability(tenant, date, service, professional?)** (m11:225-269) [F: SaasContext.tsx:801]. anon. Mesmas validações iniciais. Retorna `0` se modo != 'day', data < hoje(SP) ou dia fechado. Senão `max(0, max_capacity - count(ativos do MESMO serviço na data))`. (`professional` é ignorado.)

**book_tenant_appointment(tenant, service, professional?, name, phone, service_name, date, time, price)** (m11:274-447) [F: SaasContext.tsx:846]. anon+authenticated. `service_name` e `price` recebidos são IGNORADOS: valores gravados vêm do serviço (`_service.name`, `_service.price`) - snapshot no agendamento. Passos:
1. Booking público habilitado, senão `subscription_required`.
2. Entrada: nome trim 2..100, telefone 10..15 dígitos, `date >= hoje(SP)`; senão `invalid_input`.
3. Serviço ativo do tenant (`service_not_found`); settings (`tenant_not_found`).
4. MODO DIA: `open_weekdays` contém o dia (senão `invalid_slot`); profissional informado deve estar ativo (`professional_not_found`); lock `pg_advisory_xact_lock(hashtext(tenant||':day:'||date))`; conta ativos do mesmo serviço na data; `>= max_capacity` => `slot_taken`; se sem profissional, atribui o 1º ativo por nome (sem checar disponibilidade); grava `time='00:00'`. Permite hoje.
5. MODO HORÁRIO: `time` HH:MM (`invalid_slot`); validar: dia aberto; `start >= open_time`; `start+duração <= close_time`; não sobrepõe almoço; `start > agora(SP)`; profissional ativo se informado; lock `hashtext(tenant||':'||date)`; resolução do profissional:
   - turma (`max_capacity>1`): conflito via `tenant_slot_conflict` sem profissional; grava `professional_id=NULL`;
   - profissional escolhido: conflito para ele => `slot_taken`;
   - sem escolha e há profissionais ativos: escolhe o 1º por NOME (ordem alfabética) sem conflito; nenhum => `slot_taken`;
   - sem profissionais: conflito global.
6. INSERT com `price` do serviço; trigger cria/atualiza cliente. Retorna o uuid.
Anti-double-booking = advisory lock por tenant+data (+ checagem) - não há constraint no banco. Na API: transação + `pg_advisory_xact_lock` (usar 64 bits: `hashtextextended`) + constraint de exclusão (seção 4).

**find_tenant_appointments(tenant, phone)** (m04:618-633) [F: SaasContext.tsx:455], anon. Retorna até 10 agendamentos `active` do tenant com aquele telefone (normalizado), futuros (`date+time > agora SP`), ordenados por data/hora, campos `id, client_name, service_name, date, time`. Anti-enumeração: exige tenant_id + telefone completo exato (sem LIKE), retorna lista vazia (não erro) quando não há; MAS devolve o `client_name` completo de quem tem aquele telefone, sem rate limit - quem sabe/adivinha o telefone obtém nome e serviços. A API deve: rate limit por IP+tenant+telefone, resposta uniforme, mascarar nome, e preferir token de gestão (seção 4).

**change_tenant_appointment(id, phone, new_date?, new_time?, cancel?)** (m11:452-575) [F: SaasContext.tsx:476], anon. "Autenticação" = id do agendamento + telefone (normalizado) que bate; agendamento precisa estar `active` (senão `appointment_not_found`, mesma mensagem para id errado e telefone errado). Lock de linha `FOR UPDATE`. Regras:
1. Carrega settings (`tenant_not_found`).
2. Janela: modo dia => `appointment.date <= hoje` => `too_late`; modo horário => `(date+time) - agora < 2h` => `too_late` (inclui já passado).
3. `cancel=true` => `status='cancelled'` e fim. NÃO exige assinatura ativa.
4. Reagendar: `new_date` obrigatório (`invalid_input`); exige booking habilitado (`subscription_required`); serviço do agendamento ainda ativo (`service_not_found`).
   - Modo dia: `new_date >= hoje` e dia aberto (`invalid_slot`); lock `tenant:day:date`; conta ativos do serviço na data excluindo o próprio; `>= capacidade` => `slot_taken`; grava `date`, `time='00:00'`.
   - Modo horário: `new_time` obrigatório e HH:MM; mesmas validações de expediente/almoço/dia aberto/futuro do booking; lock; `tenant_slot_conflict(..., professional do agendamento, exclude=id)`; atualiza `date,time`. O profissional é mantido (não troca).

**update_tenant_appointment(id, status?, date?, time?)** (m11:580-698) [F: SaasContext.tsx:929,945], authenticated. Painel do dono:
1. Agendamento deve existir E `is_tenant_member` (senão `not_found`); `tenant_has_access` (senão `subscription_required`); status in (active,completed,cancelled) (`invalid_status`); settings; serviço ATIVO do agendamento (`service_not_found` mesmo para mudança só de status - bug: serviço desativado impede concluir/cancelar).
2. Se `date` informado: modo dia => `date >= hoje`, dia aberto, capacidade do dia excluindo o próprio; modo horário => `time` obrigatório HH:MM, `date >= hoje`, `start > agora`, dia aberto, dentro do expediente, fora do almoço, lock + `tenant_slot_conflict` excluindo o próprio.
3. UPDATE de `status/date/time` (modo dia grava `'00:00'`).
Lacunas: reativar (`cancelled -> active`) sem mudar data NÃO revalida conflito (permite double booking); sem regra de 2h para o dono (correto), sem checar transição de status.

**sync_tenant_client() trigger** (m05:42-66): após INSERT de agendamento com `status='active'`, faz upsert em `tenant_clients (tenant_id, phone)`: novo => `total_appointments=1`; existente => `name=` nome do último agendamento (sobrescreve), `last_seen_at=now`, `total_appointments+1`. Nunca decrementa em cancelamento/exclusão, não conta reagendamentos, não atualiza por UPDATE. Na API: fazer o upsert na mesma transação do booking e derivar contadores por consulta (ou recalcular).

### 2.4 Painel master (todas SECURITY DEFINER, `not_master` errcode 42501 se não master)
- **master_list_accounts()** (m08:156-220) [F: MasterDashboard.tsx:87]: por tenant: id, name, slug, segment, plan, subscription_status, trial_ends_at, created_at, `owner_email` e `owner_name` (do owner mais antigo em `tenant_members` join `auth.users`; nome = `raw_user_meta_data.full_name|name|email`), contagens de serviços, profissionais, agendamentos, clientes, e `revenue_total = sum(price)` de agendamentos `status <> 'cancelled'` (inclui futuros ativos, não só concluídos). Ordem `created_at desc`. N subqueries por tenant (sem paginação).
- **master_list_users()** (m08:229-255) [F]: usuários não deletados: id, email, nome, created_at, last_sign_in_at, is_master, `tenant_count` (só memberships owner).
- **master_set_subscription(tenant, plan, status, trial_ends_at?)** (m08:261-294) [F:144]: valida plan in (trial,basic,pro,enterprise) (`invalid_plan`) e status in 5 valores (`invalid_status`); atualiza plan, status, `trial_ends_at = coalesce(novo, atual)`, `updated_at`; `tenant_not_found`. Não mexe em campos billing/current_period_end.
- **master_set_tenant_owner(tenant, email)** (m08:300-333) [F:202]: acha usuário por e-mail (case-insens., não deletado; `user_not_found`); rebaixa os owners atuais (outros) para `manager`; insere/atualiza o novo como `owner`. (Mantém, por regra, um único owner.)
- **master_delete_tenant(tenant)** (m08:339-356) [F:231]: DELETE em cascata do tenant (`tenant_not_found`).
- **master_set_master(user, enabled)** (m08:362-391) [F:254]: `user_not_found`; enable => insere em `master_admins` e `user_roles(admin)`; disable => `last_master` se for o único master; remove de `master_admins` (mas deixa `user_roles` admin: inconsistência).
- **master_delete_user(user)** (m09:18-72) [F:296]: não pode excluir a si (`cannot_delete_self`) nem outro master (`cannot_delete_master`); `user_not_found`; apaga tenants em que ele é o ÚNICO owner (cascata total, mesmo havendo managers); apaga o usuário (cascata para members/roles/profile). Retorna `{deleted_tenants:n}`.
- **register_master_user() trigger** (m15:288-313): concede master à conta cujo e-mail é uma constante hardcoded NA FUNÇÃO (e no backfill m15:335-356), somente após `email_confirmed_at`. Em nova arquitetura: e-mail do master vem de variável de ambiente/seed (nunca no código/SQL), exigindo e-mail verificado.

### 2.5 Billing / assinatura (somente `service_role`; chamadas por Edge Functions/Worker, hoje no Supabase)
- **billing_apply_subscription_event(p_event_id, p_event_type, p_tenant_id, p_subscription_id, p_checkout_id, p_status, p_trial_ends_at, p_current_period_end, p_amount_cents, p_payment_id, p_method, p_canceled_due_to, p_payload)** (m10:97-207) [E: abacatepay-webhook/index.ts:206]. Idempotente: insere em `billing_events` com PK = id do log; se já existia retorna `false` sem efeito. Sem tenant => só loga (`false`). Efeitos por `p_event_type` (o `p_status` é IGNORADO, estado deriva do tipo):
  - `subscription.trial_started`: status 'trial', plan **'basic'**, grava subscription/checkout/method, `trial_started_at=now`, `trial_ends_at = p_trial_ends_at ou now+5d`, `current_period_end=NULL`, `reminder_stage=0`.
  - `subscription.completed` | `subscription.renewed`: status 'active', plan **'basic'** (sempre, mesmo se contratou pro/enterprise: bug - o plano pago está em `metadata.plan` do checkout mas não é gravado), `current_period_end = p_current_period_end ou now+1 mês`, `reminder_stage=0`; se `payment_id` e `amount_cents > 0` insere fatura `PAID` (ON CONFLICT payment_id DO NOTHING).
  - `subscription.payment_failed`: 'past_due' (exceto se já 'canceled').
  - `subscription.cancelled`: 'canceled', mantém/atualiza `current_period_end`.
  - outros: só log.
  O webhook resolve o tenant por `externalId` (`tenant_<uuid>_<método>_<yyyymmdd>`, parte [1]) ou `metadata.tenantId`, e busca `/subscriptions/get` na API AbacatePay.
- **billing_expire_trials()** (m10:225-244) [E: billing-cron:115]: `status='trial' AND trial_ends_at <= now AND billing_subscription_id IS NULL` => 'expired'; retorna nº. Trials com assinatura (cartão com trial) não expiram aqui: dependem do webhook `renewed/payment_failed`; porém `tenant_has_access` já nega acesso quando `trial_ends_at` passa (janela sem acesso até o webhook chegar).
- **billing_get_due_reminders()** (m10:254-303) [E: billing-cron:121]: tenants `trial`, sem `billing_subscription_id`, com `now < trial_ends_at <= now + 3 dias` e `billing_reminder_stage < estágio devido`; estágio devido = 1 se faltam > 48h, 2 se > 24h, senão 3; e-mail = do owner mais antigo (join `auth.users`) ou `tenants.email`.
- **billing_mark_reminder_sent(tenant, stage)** (m10:313-327) [E: billing-cron:170]: `reminder_stage = greatest(atual, stage)`.
- **billing_set_customer(tenant, customer_id, checkout_id, tax_id)** (m10:338-357) [E: create-checkout:181]: grava customer/checkout (coalesce)/tax_id e `billing_updated_at`.
- Planos/preços (docs/ABACATE_PAY.md): basic 29,90 / pro 59,90 / enterprise 119,90, cartão com 5 dias de trial, Pix sem trial. create-checkout exige owner do tenant ou master (create-checkout/index.ts:96-117).
- Cron externo: Cloudflare Worker `workers/billing-cron.ts` chama a edge function (docs/ABACATE_PAY.md §7). Na nova arquitetura: scheduler na API (node-cron/pg-boss) executando expirar trials + lembretes + (novo) expirar assinaturas vencidas.

### 2.6 Perfil / auth (sincronização com GoTrue)
- **sync_user_profile()** (m14:188-226): em INSERT/UPDATE de email, email_confirmed_at, raw_user_meta_data de `auth.users`: upsert em `profiles` com `provider = raw_app_meta_data.provider || 'email'`, `email_verified = email_confirmed_at IS NOT NULL OR provider <> 'email'` (Google conta como verificado), `full_name`/`avatar_url` de metadata (`full_name|name`, `avatar_url|picture`); em conflito preserva nome/avatar já editados (coalesce profile primeiro).
- Auth usada pelo front (todas passam para a API): signUp com e-mail+senha (+ metadata full_name) e confirmação por e-mail obrigatória (m15), signInWithPassword, signInWithOAuth Google, resend de confirmação, signOut, resetPasswordForEmail, updateUser(password), getUser, `onAuthStateChange`, sessão com refresh token (AuthContext.tsx:239-360). Senha mínima 6 (config.toml:191).

### 2.7 Legado (não portar): `get_occupied_times`, `book_appointment` (valida nome >= 2, telefone >= 10, data >= hoje Maceio; conflito via UNIQUE (date,time) dropado em m03 - hoje sem proteção!), `find_my_appointment`, `reschedule_appointment`, `cancel_appointment` (m02:73-123). Trigger `grant_first_admin`.

### 2.8 Mapa de códigos de erro (contrato atual com o front)
`authentication_required`, `invalid_tenant_data`, `slug_already_exists`, `subscription_required`, `invalid_input`, `invalid_slot`, `service_not_found`, `professional_not_found`, `tenant_not_found`, `slot_taken`, `appointment_not_found`, `not_found`, `too_late`, `invalid_status`, `invalid_plan`, `user_not_found`, `last_master`, `cannot_delete_self`, `cannot_delete_master`, `not_master`. O front trata estas strings em `src/contexts/SaasContext.tsx` / páginas; a API deve devolver os mesmos códigos em `{error:{code}}` para minimizar mudança de UI (alinhar com agentes de front/API).

---------------------------------------------------------------------------

## 3. Problemas de modelagem (com evidência)

### 3.1 Duplicação e legado
- Quatro pares duplicados (services/tenant_services, appointments/tenant_appointments, business_settings/tenant_settings, professionals/tenant_professionals) + trio de roles (user_roles/app_role/has_role) + `profiles` que espelha `auth.users`. Ver tabela 1.3. Nenhuma migração de dados legado->novo (m04 não faz INSERT SELECT).
- `drizzle/` é cópia parcial das migrations Supabase (0000-0004) com snapshots vazios; `apply_all.sql` perdeu m10; `types.ts` perdeu tabelas novas. Três "fontes" divergentes.
- `tenants` mistura identidade, branding e cobrança (13+ colunas billing); `plan` e `subscription_status` redundantes e o webhook força `plan='basic'` (m10:145,160).

### 3.2 Tipos
- Horários como `text` ('HH:MM') em `open_time/close_time/lunch_*` e `tenant_appointments.time` com comparação lexicográfica; data+hora separadas (`date`, `time text`) em vez de `timestamptz` => conversões `a.date + a.time::time` em todo conflito, fuso fixo no código SQL em 10 funções (`America/Sao_Paulo`, e `America/Maceio` no legado) e sem fuso por tenant.
- Sentinela `time='00:00'` para "dia inteiro" (m11:362; docs/MODOS_DE_AGENDAMENTO.md) é ambíguo com um slot real 00:00 (open_time pode ser '00:00', regex m04:56 permite) e força `open=00:00/close=23:59` no modo dia (m11:67-72).
- `status`, `segment`, `plan`, `subscription_status`, `site_style`, `role`, `billing_method`, `booking_mode`, `invoices.status` são `text + CHECK` (1 enum só no banco). `invoices.status` sem nenhuma restrição.
- `phone` sem CHECK em `tenant_appointments`/`tenants`; `primary_color` e `slug` sem CHECK (só validação na RPC => escrita direta pelo master ou por update de coluna `primary_color` aceita lixo; `tenants.primary_color` é UPDATE-ável pelo owner sem validar formato).
- `service_minutes` em `tenant_settings` é redundante (a duração é do serviço); default de `slot_interval_minutes` mudou 60 (legado) -> 30.
- `billing_tax_id` (CPF/CNPJ) em texto claro na tabela principal.

### 3.3 FKs, constraints, índices ausentes/frágeis
- Sem proteção estrutural contra double-booking: o unique parcial (date,time) foi removido (m03:199) e só resta advisory lock `hashtext(...)` de 32 bits dentro das RPCs. Escritas diretas do master (`GRANT INSERT, UPDATE` em m08:134) e `update_tenant_appointment` ao reativar um cancelado contornam as checagens.
- `tenant_appointments` sem FK para `tenant_clients` (cliente é inferido pelo telefone), sem `client_id`; `tenant_clients.total_appointments` desatualiza (nunca decrementa; ignora reagendar/cancelar) e `name` é sobrescrito por qualquer reserva com o mesmo telefone.
- FK de serviço virou `ON DELETE CASCADE` (m13:132-136): excluir um serviço apaga o histórico de agendamentos e reduz `revenue_total` do master. Deveria ser arquivamento (soft delete).
- `professional_id` `ON DELETE SET NULL`: ao excluir profissional, agendamentos ficam "sem profissional" e passam a ser ignorados pelo conflito "qualquer profissional" (m06:65-68).
- Índices ausentes: `tenant_members(user_id)` (usado em toda checagem RLS/AuthContext/create-checkout; o UNIQUE(tenant_id,user_id) não atende), `tenant_appointments(tenant_id, professional_id, date)`, `tenants(subscription_status, trial_ends_at)` (cron), `tenants(billing_subscription_id)` (lookup de webhook), `profiles(email)`; `master_list_accounts` roda ~8 subselects por tenant sem paginação.
- Professional <-> service: qualquer profissional atende qualquer serviço (não há tabela de habilitação).
- Sem feriados/fechamentos por tenant (`blocked_dates` é só do legado); sem `max_advance_days`; antecedência mínima fixa em 2h no código.
- `UNIQUE(slug)` é case-sensitive (a regex força minúsculas só na RPC); sem lista de slugs reservados.

### 3.4 Acoplamento com `auth.users` (Supabase)
- FKs diretas: `tenant_members.user_id`, `user_roles.user_id`, `master_admins.user_id`, `profiles.id` (todas -> `auth.users` CASCADE).
- 3 triggers dentro de `auth.users` (grant_first_admin, register_master_user, sync_user_profile) + grants a `supabase_auth_admin` (m08:427, m14:233, m15:320).
- Funções usam `auth.uid()` e `auth.jwt()` (e-mail do tenant vem do JWT, m11:110) e leem `auth.users.email/raw_user_meta_data/last_sign_in_at/deleted_at` (m08:189-199, m10:289).
- E-mail do master hardcoded em 2 funções + 2 blocos de backfill (m08:409,446; m15:301,341) e `ADMIN_EMAIL` no front legado: segredo/identidade de plataforma dentro de SQL versionado.
- `seed.sql:14-45` insere em `auth.users`/`auth.identities` com colunas internas do GoTrue.
- Storage depende de `storage.objects`/`storage.foldername` (m12).

### 3.5 Soft delete, auditoria, isolamento
- Nenhuma tabela tem `deleted_at`/`archived_at`; deleções são físicas e em cascata (tenant, usuário, serviço). Nenhum `created_by/cancelled_by/cancelled_at`; sem tabela de auditoria (ações do master, mudança de plano, cancelamentos). `updated_at` só em `tenants`/`tenant_settings`/`profiles`, sem trigger (atualizado manualmente nas RPCs; o `update` de colunas pelo front não toca `tenants.updated_at`).
- Isolamento multi-tenant depende 100% de RLS + SECURITY DEFINER com `tenant_id` passado como argumento por usuário anônimo; não há `tenant_id` implícito. Boas práticas existentes: FKs compostas `(tenant_id, id)` para serviço/profissional. Faltam para cliente e para a policy de storage com regex de uuid. Funções `is_tenant_member` são avaliadas por linha nas policies (custo).
- Roles `manager`/`staff` existem no CHECK mas não têm semântica (todas = membro pleno). Master tem bypass inserido dentro de `is_tenant_member`/`tenant_has_access`, o que mistura "acesso por assinatura" com "ser super admin".
- Anti-enumeração/abuso: telefone como único segredo de gestão do agendamento; sem rate limit; `find_tenant_appointments` vaza `client_name`; uuid do agendamento + telefone para cancelar.
- Regras de assinatura: `canceled` perde acesso imediatamente apesar de `current_period_end` futuro; `active` nunca expira por data; janela trial-cartão entre `trial_ends_at` e webhook; sem estado "grace".
- Segurança de processo: docs/ABACATE_PAY.md:~140 lista chave service role exposta e token Cloudflare a rotacionar (fora do escopo desta análise; apenas registrar).

---------------------------------------------------------------------------

## 4. Proposta de modelo novo (PostgreSQL 16/17 puro)

Princípios: nomes `snake_case`, plural; PK `uuid default gen_random_uuid()` (nativo PG13+; opcional `uuidv7()` no PG18); `timestamptz` para instantes; `created_at/updated_at` com UM trigger genérico `set_updated_at`; ENUM nativos; dinheiro `numeric(10,2)` no catálogo (compatível com o front) e `integer` em centavos nas faturas; sem RLS/RPC: a API aplica autorização, e o banco guarda apenas invariantes (constraints, exclusion, unique). Multi-tenant por coluna `tenant_id` + FKs compostas `(tenant_id, id)`.

Decisões que precisam de confirmação do time estão marcadas com (DECISÃO).

### 4.1 DDL em esboço

```sql
-- 0000: extensões e enums
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- exclusion constraint com uuid
CREATE EXTENSION IF NOT EXISTS citext;       -- e-mail/slug case-insensitive

CREATE TYPE platform_role       AS ENUM ('user','master');
CREATE TYPE member_role         AS ENUM ('owner','manager','staff');
CREATE TYPE tenant_segment      AS ENUM ('salon','barbershop','gym','clinic','services');
CREATE TYPE site_style          AS ENUM ('clean','warm','bold');
CREATE TYPE booking_mode        AS ENUM ('time','day');
CREATE TYPE plan_tier           AS ENUM ('basic','pro','enterprise');            -- 'trial' deixa de ser plano
CREATE TYPE subscription_status AS ENUM ('trial','active','past_due','canceled','expired');
CREATE TYPE billing_method      AS ENUM ('CARD','PIX');
CREATE TYPE appointment_status  AS ENUM ('active','completed','cancelled','no_show');
CREATE TYPE cancel_actor        AS ENUM ('client','owner','master','system');
CREATE TYPE invoice_status      AS ENUM ('PAID','PENDING','FAILED','REFUNDED');
CREATE TYPE token_purpose       AS ENUM ('verify_email','reset_password');

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

-- 0001: identidade (substitui auth.users, profiles, master_admins, user_roles)
CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             citext NOT NULL,
  password_hash     text,                          -- argon2id/bcrypt; NULL = só login social
  full_name         text,
  avatar_url        text,
  email_verified_at timestamptz,                   -- NULL = não verificado (bloqueia login por senha)
  platform_role     platform_role NOT NULL DEFAULT 'user',   -- master = 'master'
  failed_login_count smallint NOT NULL DEFAULT 0,
  locked_until      timestamptz,
  last_sign_in_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  CONSTRAINT users_email_format CHECK (position('@' in email) > 1)
);
CREATE UNIQUE INDEX users_email_key ON users (email) WHERE deleted_at IS NULL;

CREATE TABLE auth_identities (                     -- Google (e futuros provedores)
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         text NOT NULL CHECK (provider IN ('google')),
  provider_user_id text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_user_id)
);
CREATE INDEX auth_identities_user_idx ON auth_identities (user_id);

CREATE TABLE refresh_tokens (                      -- rotação com detecção de reuso (família)
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id   uuid NOT NULL,
  token_hash  bytea NOT NULL UNIQUE,               -- sha256 do token opaco
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  replaced_by uuid REFERENCES refresh_tokens(id),
  user_agent  text, ip inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_idx   ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

CREATE TABLE one_time_tokens (                     -- verificação de e-mail e reset de senha
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    token_purpose NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX one_time_tokens_user_idx ON one_time_tokens (user_id, purpose);

-- 0002: tenancy
CREATE TABLE tenants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          citext NOT NULL,
  name          text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  segment       tenant_segment NOT NULL DEFAULT 'salon',
  phone         text NOT NULL CHECK (phone ~ '^[0-9]{10,15}$'),
  email         citext,
  logo_key      text,                              -- chave do arquivo (não URL)
  primary_color text NOT NULL DEFAULT '#ec4899' CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  site_style    site_style NOT NULL DEFAULT 'warm',
  bio           text,
  address       text,
  timezone      text NOT NULL DEFAULT 'America/Sao_Paulo',   -- validar contra pg_timezone_names na API
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CONSTRAINT tenants_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 60)
);
CREATE UNIQUE INDEX tenants_slug_key ON tenants (slug) WHERE deleted_at IS NULL;
-- slugs reservados (login, admin, planos, onboarding, api, demo...) validados na API

CREATE TABLE tenant_members (
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  role       member_role NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX tenant_members_user_idx ON tenant_members (user_id);
CREATE UNIQUE INDEX tenant_members_one_owner ON tenant_members (tenant_id) WHERE role = 'owner';
-- (DECISÃO) um único owner por tenant: é o que master_set_tenant_owner já impõe (m08:325-331)

CREATE TABLE tenant_settings (
  tenant_id             uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  booking_mode          booking_mode NOT NULL DEFAULT 'time',
  open_time             time,                      -- NULL permitido no modo 'day' (some o sentinela 00:00/23:59)
  close_time            time,
  lunch_start           time,
  lunch_end             time,
  slot_interval_minutes smallint NOT NULL DEFAULT 30 CHECK (slot_interval_minutes BETWEEN 5 AND 720),
  open_weekdays         smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
  min_notice_minutes    integer NOT NULL DEFAULT 120 CHECK (min_notice_minutes >= 0),   -- regra das 2h
  max_advance_days      smallint NOT NULL DEFAULT 90 CHECK (max_advance_days BETWEEN 1 AND 365),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(open_weekdays) > 0 AND open_weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  CHECK (booking_mode = 'day' OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time)),
  CHECK ((lunch_start IS NULL) = (lunch_end IS NULL)),
  CHECK (lunch_start IS NULL OR (lunch_end > lunch_start AND lunch_start >= open_time AND lunch_end <= close_time))
);

CREATE TABLE tenant_closures (                     -- substitui blocked_dates (agora por tenant)
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  date      date NOT NULL,
  reason    text,
  UNIQUE (tenant_id, date)
);

-- 0003: catálogo
CREATE TABLE services (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name             text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  description      text,
  duration_minutes smallint NOT NULL CHECK (duration_minutes BETWEEN 5 AND 720),
  price            numeric(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  capacity         smallint NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 500),  -- >1 = turma / vagas/dia
  active           boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0,
  archived_at      timestamptz,                    -- "excluir" = arquivar (preserva histórico)
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE INDEX services_tenant_idx ON services (tenant_id, active, sort_order) WHERE archived_at IS NULL;

CREATE TABLE professionals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  role_title  text NOT NULL DEFAULT 'Profissional',
  phone       text CHECK (phone ~ '^[0-9]{10,15}$'),
  avatar_key  text,
  active      boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE INDEX professionals_tenant_idx ON professionals (tenant_id, active) WHERE archived_at IS NULL;
-- (opcional, fase 2) professional_services(professional_id, service_id) para restringir quem faz o quê

-- 0004: clientes e agenda
CREATE TABLE clients (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  phone      text NOT NULL CHECK (phone ~ '^[0-9]{10,15}$'),
  email      citext,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone),
  UNIQUE (tenant_id, id)
);
CREATE INDEX clients_tenant_name_idx ON clients (tenant_id, name);
-- total_appointments/last_seen_at: derivar por consulta (ou view materializada) em vez de contador mutável

CREATE TABLE appointments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL,
  service_id        uuid NOT NULL,
  professional_id   uuid NOT NULL,                 -- todo tenant tem >=1 profissional (já é criado no onboarding)
  client_id         uuid NOT NULL,
  -- snapshots (histórico imutável mesmo se serviço/profissional mudarem)
  service_name      text NOT NULL,
  professional_name text NOT NULL,
  client_name       text NOT NULL,
  client_phone      text NOT NULL CHECK (client_phone ~ '^[0-9]{10,15}$'),
  price             numeric(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_minutes  smallint NOT NULL,             -- snapshot: conflito não muda se o serviço mudar
  starts_at         timestamptz NOT NULL,
  ends_at           timestamptz NOT NULL,
  all_day           boolean NOT NULL DEFAULT false,-- modo 'day' (starts_at = 00:00 local; sem sentinela de texto)
  exclusive         boolean NOT NULL DEFAULT true, -- false = turma (service.capacity > 1)
  status            appointment_status NOT NULL DEFAULT 'active',
  manage_token_hash bytea,                         -- link de gestão enviado ao cliente (substitui "telefone como segredo")
  cancelled_at      timestamptz,
  cancelled_by      cancel_actor,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (tenant_id, service_id)      REFERENCES services(tenant_id, id)      ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, professional_id) REFERENCES professionals(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, client_id)       REFERENCES clients(tenant_id, id)       ON DELETE RESTRICT,
  -- IMPEDE double-booking de atendimento individual por profissional (arquivo custom, drizzle não gera EXCLUDE)
  CONSTRAINT appointments_no_overlap EXCLUDE USING gist (
    professional_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status = 'active' AND exclusive AND NOT all_day)
);
CREATE INDEX appointments_tenant_start_idx ON appointments (tenant_id, starts_at);
CREATE INDEX appointments_prof_start_idx   ON appointments (professional_id, starts_at) WHERE status = 'active';
CREATE INDEX appointments_phone_idx        ON appointments (tenant_id, client_phone, starts_at) WHERE status = 'active';
CREATE INDEX appointments_client_idx       ON appointments (client_id);

-- 0005: cobrança (separada de tenants)
CREATE TABLE tenant_subscriptions (
  tenant_id                uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  plan                     plan_tier NOT NULL DEFAULT 'basic',
  status                   subscription_status NOT NULL DEFAULT 'trial',
  trial_started_at         timestamptz NOT NULL DEFAULT now(),
  trial_ends_at            timestamptz NOT NULL DEFAULT now() + interval '5 days',
  current_period_end       timestamptz,
  canceled_at              timestamptz,
  billing_method           billing_method,
  provider                 text NOT NULL DEFAULT 'abacatepay',
  provider_customer_id     text,
  provider_subscription_id text,
  provider_checkout_id     text,
  tax_id_encrypted         bytea,                  -- CPF/CNPJ criptografado na aplicação
  reminder_stage           smallint NOT NULL DEFAULT 0 CHECK (reminder_stage BETWEEN 0 AND 3),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tenant_subscriptions_provider_sub_key ON tenant_subscriptions (provider_subscription_id) WHERE provider_subscription_id IS NOT NULL;
CREATE INDEX tenant_subscriptions_status_idx ON tenant_subscriptions (status, trial_ends_at);

CREATE TABLE billing_events (
  id                text PRIMARY KEY,              -- id do log do provedor (idempotência)
  tenant_id         uuid REFERENCES tenants(id) ON DELETE CASCADE,
  event_type        text NOT NULL,
  provider_subscription_id text,
  payload           jsonb NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  processed_at      timestamptz
);
CREATE INDEX billing_events_tenant_idx ON billing_events (tenant_id);

CREATE TABLE invoices (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_payment_id text UNIQUE,
  amount_cents        integer NOT NULL CHECK (amount_cents >= 0),
  status              invoice_status NOT NULL,
  method              billing_method,
  paid_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoices_tenant_idx ON invoices (tenant_id, created_at DESC);

-- 0006: auditoria (ações do master, mudança de plano, cancelamentos, exclusões)
CREATE TABLE audit_log (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     uuid REFERENCES tenants(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_type    text NOT NULL CHECK (actor_type IN ('user','master','client','system','webhook')),
  action        text NOT NULL,                     -- 'appointment.cancel', 'master.set_subscription'...
  entity        text NOT NULL,
  entity_id     text,
  diff          jsonb,
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_tenant_idx ON audit_log (tenant_id, created_at DESC);

-- 0007 (custom): triggers updated_at em users, tenants, tenant_settings, services, professionals, clients,
-- appointments, tenant_subscriptions (CREATE TRIGGER ... BEFORE UPDATE ... EXECUTE FUNCTION set_updated_at()).
```

### 4.2 Como cada regra de negócio é coberta
- **Double-booking**: individual => EXCLUDE por `professional_id + tstzrange` (acima), com a API sempre atribuindo um profissional antes do INSERT (mesma regra "primeiro livre por nome"). A exclusion é a rede de segurança; a API ainda trata o erro `23P01` como `slot_taken`.
- **Turmas (`capacity>1`) e modo dia** (contagem, não exclusão): `exclusive=false`/`all_day=true` ficam fora da constraint; a API usa transação + `pg_advisory_xact_lock(hashtextextended(tenant_id||':'||data,0))` + `count()` (como hoje). (DECISÃO) A regra atual "turma bloqueia qualquer outro serviço sobreposto" só é replicável na API; alternativa mais limpa: tabela `service_sessions(id, tenant_id, service_id, professional_id, starts_at, ends_at, capacity)` com EXCLUDE entre sessões do mesmo profissional e `appointments.session_id`, contando vagas com `SELECT ... FOR UPDATE` da sessão.
- **Modo dia**: `all_day=true`, `starts_at` = 00:00 local do tenant, sem sentinela `'00:00'`.
- **Acesso por assinatura** (`tenant_has_access`): vira `hasAccess(sub, now) = sub.status='active' (e, se quiser, current_period_end>now) OR (sub.status='trial' AND now<trial_ends_at) OR (sub.status='canceled' AND current_period_end>now)`; master tratado fora (middleware `platform_role='master'`), nunca dentro da função de assinatura.
- **Master**: `users.platform_role='master'` (sem tabela própria). Bootstrap por seed/CLI usando `MASTER_EMAIL`/`MASTER_PASSWORD` do ambiente (não hardcode em SQL) e só vale com `email_verified_at` preenchido. API garante "nunca ficar sem master". Todas as ações master gravam `audit_log`.
- **Cliente público sem login**: ao reservar, gerar token aleatório, guardar `sha256` em `manage_token_hash`, enviar link (WhatsApp/e-mail) para ver/cancelar/reagendar; manter busca por telefone apenas com OTP ou com resposta mascarada + rate limit.
- **Trial/expiração**: scheduler na API (substitui Worker/pg_cron): `expire_trials`, `reminders` (estágios 48h/24h/último dia), e novo `expire_past_due/canceled` por `current_period_end`.
- **Soft delete**: `deleted_at` em users/tenants; `archived_at` em serviços/profissionais (RESTRICT nos FKs de appointments). Exclusão definitiva (LGPD/master) via job que remove em ordem.
- **Fuso**: `tenants.timezone`; API converte `date+HH:MM` -> `timestamptz` com a biblioteca de datas (ex.: `Temporal`/`luxon`) e nunca com `AT TIME ZONE` espalhado.
- **Auditoria de contador de clientes**: removida; `clients` sem contadores.

### 4.3 Mapeamento do esquema antigo -> novo
| Antigo | Novo | Observação |
|---|---|---|
| auth.users + profiles + master_admins + user_roles | users (+ auth_identities) | `encrypted_password` do GoTrue é bcrypt (`$2a$`): pode ser importado direto em `password_hash` para não forçar reset de senha; `email_confirmed_at -> email_verified_at`; `raw_user_meta_data.full_name -> full_name`; Google em `auth.identities -> auth_identities` |
| tenants (billing_*) | tenants + tenant_subscriptions | `plan='trial'` -> plan 'basic' + status trial |
| tenant_services / tenant_professionals | services / professionals | `max_capacity -> capacity` |
| tenant_appointments (date, time) | appointments (starts_at, ends_at) | converter `date+time` em `America/Sao_Paulo`; `time='00:00'` em tenants `booking_mode='day'` => `all_day=true`; criar `clients` a partir de `(tenant_id, phone)` |
| tenant_clients | clients | descartar contadores |
| blocked_dates | tenant_closures | só se `/legacy-nails` for mantido (era global) |
| legados (services, appointments, business_settings, professionals, user_roles) | descartados | sem migração de dados (nunca foram migrados antes) |

---------------------------------------------------------------------------

## 5. Estratégia de migrations

**Ferramenta**: `drizzle-kit` (já em `package.json:75`) + `drizzle-orm` com driver `postgres` (já em `package.json:83`) ou `pg`. Fluxo: `drizzle/schema.ts` (TypeScript, fonte de verdade) -> `drizzle-kit generate` produz SQL versionado em `drizzle/migrations/` -> `drizzle-kit migrate` (dev/CI) ou o migrator programático (`drizzle-orm/postgres-js/migrator`) no boot/job de deploy da API. Ajustar `drizzle.config.ts` para `DATABASE_URL` (hoje `LOVABLE_DB_MIGRATION_URL`, linha 8).

O que o drizzle gera sozinho: tabelas, enums (`pgEnum`), `check()`, índices parciais (`.where()`), FKs compostas, uniques. O que exige migration CUSTOM (`drizzle-kit generate --custom`): `CREATE EXTENSION`, `EXCLUDE USING gist`, tipo `citext` (customType), função/trigger `set_updated_at`, `tstzrange`. Regras: nunca editar uma migration já aplicada; só migrations forward; `down` por reversão manual documentada; revisar o SQL gerado em PR.

**Descartar** o conteúdo atual de `drizzle/migrations` (0000-0004 são a cópia do legado/Supabase) e de `supabase/migrations`, `apply_all.sql`, `apply_hosted_pending.sql`, `aplicar_hosted.sh` (mover para `docs/legacy-supabase/` ou remover após o corte; manter m00..m15 como referência histórica desta análise). Recomeçar numeração (baseline) em vez de reaproveitar o journal.

**Lista de migrations limpas e ordenadas**
1. `0000_extensions_enums` (custom): `btree_gist`, `citext`, todos os `CREATE TYPE`, função `set_updated_at`.
2. `0001_identity`: `users`, `auth_identities`, `refresh_tokens`, `one_time_tokens`.
3. `0002_tenancy`: `tenants`, `tenant_members`, `tenant_settings`, `tenant_closures`.
4. `0003_catalog`: `services`, `professionals`.
5. `0004_clients_appointments`: `clients`, `appointments` (+ índices).
6. `0005_appointments_exclusion` (custom): `appointments_no_overlap` (EXCLUDE gist). Separada para facilitar rollback e porque o drizzle não a modela.
7. `0006_billing`: `tenant_subscriptions`, `billing_events`, `invoices`.
8. `0007_audit`: `audit_log`.
9. `0008_updated_at_triggers` (custom): triggers `set_updated_at` nas tabelas com `updated_at`.
10. (opcional) `0009_service_sessions` se a decisão for sessões para turmas; `0010_professional_services`.
Todas em transação única por arquivo (nenhuma usa `CREATE INDEX CONCURRENTLY`; para bases com dados futuras usar migrations próprias fora de transação).

**ETL único Supabase -> novo** (script TS fora do drizzle, `scripts/import-from-supabase.ts`, roda uma vez, idempotente por id, em transação): ordem `users` (de `auth.users` + `profiles`), `auth_identities`, `tenants`/`tenant_subscriptions`, `tenant_members`, `tenant_settings` (text -> time), `services`/`professionals`, `clients`, `appointments` (date+time -> timestamptz), `invoices`, `billing_events`. Preservar os mesmos uuids para manter links públicos e referências do gateway (`externalId tenant_<uuid>_...`). Validar contagens e a ausência de sobreposição antes de ligar a exclusion constraint (criar a constraint por último ou `NOT VALID` não existe para EXCLUDE: importar primeiro, depois adicionar; falhas listam conflitos reais que hoje passaram pelas brechas descritas em 3.3).

**Seed de desenvolvimento** (`drizzle/seed.ts`, comando `npm run db:seed`, bloqueado se `NODE_ENV=production`): replica `supabase/seed.sql` sem tocar em `auth.*`: usuário demo (`demo@agendou.dev`, senha de dev hasheada com a mesma lib da API, `email_verified_at=now()`), tenant `demo-studio` (uuids fixos `3333...`, `4444...`, `5555...`, `6666...` como hoje), settings 09:00-19:00 almoço 12:00-13:30 passo 30, serviços Manicure/Pedicure/Alongamento em fibra (60/60/120 min, 80/70/180), profissional "Laryssa Resende", assinatura `active` 365 dias, 2 agendamentos para amanhã 10:00 e 14:00 (calculados no fuso do tenant). Master de dev criado só se `MASTER_EMAIL`/`MASTER_PASSWORD` existirem no ambiente. Um segundo seed opcional gera massa (N tenants/agendamentos) para testes de carga do conflito.

**Testes de banco mínimos** (um arquivo de integração com Postgres em Docker): (1) exclusion impede dois agendamentos sobrepostos do mesmo profissional e permite adjacentes `[10:00,11:00)`/`[11:00,12:00)`; (2) 20 reservas concorrentes no mesmo slot => exatamente 1 sucesso (`23P01` -> `slot_taken`); (3) turma respeita capacidade sob concorrência; (4) FKs compostas impedem agendamento com serviço de outro tenant; (5) unique parcial de slug e e-mail com soft delete.

**Docker**: `postgres:17` (mesma major do `config.toml:db.major_version = 17`), volume nomeado, healthcheck `pg_isready`, `POSTGRES_INITDB_ARGS` com locale `pt_BR.UTF-8` opcional; extensões `btree_gist` e `citext` já vêm no contrib da imagem oficial.

---------------------------------------------------------------------------

## 6. Riscos / pontos para decisão (resumo)
1. Manter ou não `/legacy-nails` (tabelas legadas, `blocked_dates`, RPCs mono-tenant). Recomendado: remover.
2. Semântica de turmas (bloqueio total do recurso) e modo dia (capacidade por serviço/dia): manter em código com lock ou migrar para `service_sessions`.
3. Permissões de `manager`/`staff` (hoje inexistentes): definir matriz na API ou remover os valores.
4. Importar hashes bcrypt do GoTrue (sem reset de senha) vs. forçar redefinição.
5. Política de acesso para `canceled` com período pago e janela do trial com cartão (3.5).
6. Plano real contratado deve vir de `metadata.plan` do checkout (hoje sempre 'basic').
7. Limite de tenants por usuário (abuso do trial) e lista de slugs reservados.
8. Fuso por tenant (default `America/Sao_Paulo`).
9. Anti-enumeração por telefone: adotar token de gestão + OTP/rate limit.
10. Bugs de regra a corrigir ao portar (não replicar): reativação sem checagem de conflito; `service_not_found` ao concluir/cancelar com serviço inativo; profissionais inativos contados no conflito; `master_set_master(false)` não remove `user_roles`; `revenue_total` contando futuros.
