# Análise 1 — Frontend (Vite + React + shadcn + Supabase)

Escopo: `src/**` e configs da raiz (vite, tsconfig, eslint, tailwind, postcss, index.html, components.json). O `.env` não foi lido (só se confirmou que existe; as chaves esperadas vêm de `src/integrations/supabase/client.ts:6-7`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Nada foi editado no projeto.

Método: grep com `rg/grep` de imports (estáticos e `import()`; não há `React.lazy` nem `import()` no `src`) + script de alcançabilidade a partir de `src/main.tsx` (grafo de imports resolvendo `@/` e relativos). "Inalcançável" = não importado transitivamente por `main.tsx`.

Números: ~19,2 mil linhas em `src/`. 6 arquivos concentram ~5,4 mil linhas (28%).

---

## 1. Arquivos grandes: responsabilidades misturadas e como quebrar

### 1.1 `src/contexts/SaasContext.tsx` (1045 linhas) — o maior problema
Mistura 7 responsabilidades num único provider (re-renderiza toda a árvore a cada mudança):

| Linhas | Responsabilidade | Destino proposto |
|---|---|---|
| 120-146 | persistência localStorage de demo (`loadDemoData`) | `features/demo/demoStore.ts` |
| 148-161 | validadores `requiredString/requiredNumber/isRecord` (parser manual de JSON) | Schema `zod` no `features/public-booking/api/schemas.ts` (zod já está no package.json, sem uso) |
| 165-340 | carga do workspace do dono (5 queries em paralelo + mapeamento snake->domínio + merge com dados demo) | `features/workspace/api/getWorkspace.ts` + `useWorkspace()` (react-query) |
| 342-363 | efeitos de sync para localStorage (4 efeitos + tenant atual) | `features/demo/` apenas (a API real não precisa) |
| 365-484 | páginas públicas (`loadPublicTenantPage`, `findPublicAppointments`, `changePublicAppointment`) | `features/public-booking/api/*` + hooks |
| 497-691 | CRUD de tenant/serviços/profissionais, cada um com **dois ramos** (remoto vs. mock local) via `isRemoteTenant` (`:497`, heurística `UUID_PATTERN` em `:161`) | `features/services/api`, `features/team/api`, `features/tenant/api` com `useMutation` |
| 693-819 | disponibilidade (`getAvailableSlots` local, `getRemoteAvailableSlots`, `getDayAvailability`) | `features/scheduling/` (lib `slots` + hook `useAvailability`) |
| 821-979 | `bookAppointment/cancel/reschedule` com ramo local (regra de capacidade replicada no cliente) e remoto | `features/appointments/api` + `features/demo` |
| 981-999 | `getTenantMetrics` (agregação no cliente) | `features/dashboard/lib/metrics.ts` (ou endpoint `GET /tenants/:id/metrics`) |

Problema estrutural: o "modo demo" (dados fictícios em localStorage + `mock-data.ts`) e o modo real convivem no mesmo contexto. Com a API própria, o ideal é: **demo = adapter separado** (mesma interface de API, implementação em memória) injetado via `ApiProvider`, removendo todos os `if (isRemoteTenant(...))`.

### 1.2 `src/pages/Onboarding.tsx` (1118 linhas)
- 21 `useState` (`:123-208`), formulário de 4 passos inline: step1 `:526`, step2 `:583`, step3 `:643`, step4 `:832` (modo de agendamento + dias úteis `:835`, primeiro serviço `:931`).
- Lógica de negócio na UI: gerador de slug (`:211-221`), sugestão de cor/serviço por segmento (`:225-246`), luminância/contraste (`:145-153`, duplicada em `PublicBooking.tsx:58-64`), decisão de almoço por segmento (`:283-284`: `gym` ou `day` => sem almoço), rascunho em sessionStorage + IndexedDB (`:179-196`, `:344-365`, `:403`), upload de logo pós-criação (`:299-318`), chamada RPC (`:272`), `const isSlugTaken = false;` (`:223`, código morto/stub: não há checagem de slug).
- Modo demo (`?demo=1`) embutido (`:122`, `:397`, tela `:411-459`).
- Quebra: `features/onboarding/pages/OnboardingPage.tsx` (orquestra o wizard) + `components/{StepBusiness,StepSegment,StepAppearance,StepHoursService,DemoSummary}.tsx` + `hooks/useOnboardingForm.ts` (reducer único) + `hooks/useOnboardingDraft.ts` (sessionStorage + `logo-draft`) + `lib/{slugify,segments,palettes}.ts` + `api/createTenant.ts`.

### 1.3 `src/pages/LandingPage.tsx` (1174 linhas)
- Só apresentação, mas monolítica: header+menu mobile `:~190-330`, e seções por comentário: Hero `:336`, Métricas `:406`, Garantias `:444`, Demonstrações `:461`, Sobre `:566`, Recursos `:586`, Como funciona `:634`, Personalização `:678`, Planos `:820`, Depoimentos `:950`, FAQ `:974`, CTA final `:1032`, Footer `:1080`.
- Dados inline (`metrics :84`, `testimonials :115`, `heroBackgrounds :146`) enquanto o resto do conteúdo está em `config/landing.ts` (inconsistente); classes de CTA repetidas como constantes (`:46-57`).
- Importa preços de `lib/billing.ts` (`BILLING_PLANS`) — acoplamento landing->billing (aceitável, mas melhor via `features/billing/plans.ts` compartilhado).
- Quebra: `features/landing/pages/LandingPage.tsx` compondo `components/{LandingHeader,Hero,Metrics,Guarantees,Demos,About,Features,HowItWorks,Personalization,Pricing,Testimonials,Faq,FinalCta,Footer}.tsx`; mover `metrics/testimonials/heroBackgrounds` para `config/landing.ts`. Arquivo contém BOM (`\ufeff` na linha 1).

### 1.4 `src/pages/PublicBooking.tsx` (884 linhas)
- 29 `useState`, 9 `useEffect`, 4 `useMemo`. Mistura: carga da página pública (`:187-217`), disponibilidade por slot (`:226-254`) e por dia (`:256-285`), lookup de agendamentos por telefone com debounce (`:287-312`), foco de acessibilidade (`:314-319`), validação de cliente (`:455-464`), submissão (`:466-564`), **montagem da mensagem de WhatsApp** e `window.open` com `setTimeout` (`:529-563`), reset (`:566-587`), tema por CSS vars (`:32-89`: `hexToHsl`, `getThemeStyle`), diálogo "Meus agendamentos" (`:764+`, cancela com `confirm()` em `:814`).
- Ramo duplo local/remoto: `isRemoteTenant` (`:127`), `availableSlots` (`:367-376`), `myAppointments` (`:589-598`).
- Quebra: `features/public-booking/pages/PublicBookingPage.tsx`, `hooks/{usePublicTenant,useAvailability,useMyAppointments,useBookingFlow}.ts`, `lib/{theme.ts (hexToHsl/getThemeStyle/contrast),whatsappMessage.ts}`, `components/{BookingHeader,MyAppointmentsDialog,NotFoundCard}.tsx` + os já existentes `public-booking/{BookingStepper,ServiceStep,TimeStep,ConfirmStep}`.

### 1.5 `src/pages/AdminDashboard.tsx` (713 linhas)
- 24 `useState`; é o painel inteiro + versão demo (`demoMode` prop, `:53`). Abas por `TabsContent`: agenda `:349`, serviços `:363`, equipe `:478`, horários `:559`, configurações `:657`.
- Mistura: tema dark/light com efeito em `document.documentElement` (`:76-119`), espelhamento de `currentTenant` em 9 estados de formulário (`:96-132`), cálculo de status de assinatura/trial (`:153-166`, duplicado em `ProtectedRoute.tsx:~190-197`), upload/remoção de logo com rollback (`:272-309`), modais de criação (`:84-93, :373, :488`), `confirm()` nativo (`:457`, `:540`).
- Quebra: `features/admin/pages/AdminDashboardPage.tsx` + `features/{appointments,services,team,hours,settings}/components/*Tab.tsx` (cada aba com seu formulário/modais) + `hooks/useAdminTheme.ts` + `features/billing/lib/subscription.ts` (`isBlocked`, `trialDaysRemaining`).
- `DemoAdminDashboard.tsx` (34 linhas) apenas reaproveita `AdminDashboard demoMode`.

### 1.6 `src/pages/MasterDashboard.tsx` (728 linhas)
- Super-admin: 8 `useState`; carrega 2 RPCs (`:87-88`), 6 ações (`setSubscription :144`, `setOwner :202`, `deleteTenant :231`, `setMaster :254`, `deleteUser :296`), UIs com `window.prompt` (`:195, :221, :286`), tabs "contas" `:457-622` e "usuários" `:624-721`. Regras como "estender trial em N dias" (`:~172`) e mapeamento de mensagens de erro por substring (`'user_not_found'`, `'last_master'`, `'cannot_delete_self'`...) vivem na UI.
- Quebra: `features/master/{api,hooks,components/{AccountsTable,UsersTable,MasterStats},pages/MasterDashboardPage.tsx}`, ações como `useMutation` com `invalidateQueries`; a API deve devolver **códigos de erro estáveis** (`error.code`), não texto.

### 1.7 `src/contexts/AuthContext.tsx` (400 linhas)
- Mistura: cliente Supabase Auth, tradução de erros (`friendlyAuthError :39-66`, dependente de strings do GoTrue), tradução `SupabaseUser -> AuthUser` (`:109-138`), carga de memberships/master/profile com 3 queries diretas (`:148-201`), OAuth Google + `sessionStorage('auth_next')` (`:304-317`), `safeRedirectPath` exportado do contexto (`:93`, usado por `AuthCallback`), recuperação de senha (`:336-353`).
- Quebra: `features/auth/{api/authApi.ts, context/AuthProvider.tsx (só estado de sessão), hooks/useSession.ts, lib/{authErrors,redirect}.ts}`. `ownedTenantIds`/`isMaster` devem vir **numa única chamada** `GET /auth/me`.

### 1.8 Outros acima de 250 linhas
- `LoginPage.tsx` (479): 4 modos num componente (`login|register|recovery|update-password`, `:23`) -> 4 formulários + `useLoginFlow`.
- `components/ui/sidebar.tsx` (761), `carousel.tsx`, `chart.tsx`, `menubar.tsx`: shadcn gerado; **inalcançáveis** (ver §3).
- `components/landing/BookingDemo.tsx` (499): inalcançável (§3).
- `components/admin/AgendaDay.tsx` (432), `public-booking/TimeStep.tsx` (298), `config/landing.ts` (283), `lib/mock-data.ts` (275): ok mas AgendaDay mistura lista, filtros, sheet e cancelamento (`confirm` em `:142`).

---

## 2. Acoplamento ao Supabase e endpoints REST equivalentes

Convenções sugeridas: base `/api/v1`; JSON; autenticação `Authorization: Bearer <access>` + refresh em cookie httpOnly; erros `{ "error": { "code": "slot_taken", "message": "..." } }` com HTTP 4xx (o front hoje decide por substring de mensagem: `PublicBooking.tsx:510`, `Onboarding.tsx:292`, `MasterDashboard.tsx:206,260,~300`). Datas `yyyy-MM-dd`, horas `HH:mm`, dinheiro numérico.

### 2.1 Ponto de entrada / infraestrutura
| Arquivo:linha | Acoplamento | Ação |
|---|---|---|
| `src/integrations/supabase/client.ts:1-50` | `createClient`, fetch customizado para chaves `sb_publishable_`, `flowType:'pkce'`, `detectSessionInUrl` | Substituir por `shared/lib/http.ts` (fetch/axios com interceptor de Bearer + refresh) |
| `src/integrations/supabase/previewAuthStorage.ts` (143 linhas) | Broker `postMessage` para o editor Lovable (`lovable-preview-auth:*`), lista de domínios `lovable.app`, `gptengineer.app` | **Excluir inteiro.** É infra do Lovable, sem função fora dele; guarda token em `localStorage`. Importado apenas por `client.ts:4` |
| `src/integrations/supabase/types.ts` (695 linhas) | Tipos "gerados" **na verdade editados à mão** (`TableShape` `:11-16`, cabeçalho diz "auto-generated" mas as tabelas `tenants...tenant_appointments` `:24-272` e RPCs multi-tenant `:412-525` foram adicionadas manualmente). Importado só por `client.ts:3`. Contém tabelas legadas (`appointments :275`, `blocked_dates :308`, `business_settings :326`, `services :365`, `user_roles :389`) | Substituir por `features/*/types.ts` derivados de **contrato OpenAPI** (ex.: `openapi-typescript`) ou schemas zod compartilhados com a API |
| `src/vite-env.d.ts`, `index.html` | sem referência a Supabase | ok |
| `package.json` | `@supabase/supabase-js` | remover |
| `vite.config.ts:4,15` | `lovable-tagger` (`componentTagger()` em dev) | remover (também `components.json` é só shadcn, manter) |

### 2.2 Auth (`src/contexts/AuthContext.tsx`, `src/pages/Admin.tsx`)
| Arquivo:linha | Chamada Supabase | Endpoint REST equivalente |
|---|---|---|
| AuthContext `:275` | `auth.signUp({email,password,options:{data:{full_name},emailRedirectTo}})` | `POST /auth/register` body `{email,password,fullName}` -> `201 {requiresEmailConfirmation:true}` (ou `{accessToken,user}` se confirmação desligada). API envia e-mail com link `.../auth/callback?token=` |
| `:297` | `auth.signInWithPassword` | `POST /auth/login` `{email,password}` -> `{accessToken,expiresIn,user}` + cookie refresh. Erros: `invalid_credentials`, `email_not_confirmed`, `rate_limited` |
| `:308` | `auth.signInWithOAuth({provider:'google',redirectTo,queryParams})` | `GET /auth/google/start?redirect=/admin` (302 ao Google) e `GET /auth/google/callback` (302 de volta ao `/auth/callback` do SPA) |
| `:322` | `auth.resend({type:'signup',email})` | `POST /auth/resend-confirmation` `{email}` -> `204` |
| `:332` | `auth.signOut()` | `POST /auth/logout` -> `204` (revoga refresh) |
| `:339` | `auth.resetPasswordForEmail(email,{redirectTo:/login?mode=recovery})` | `POST /auth/password/forgot` `{email}` -> `204` (sempre 204, sem enumeração) |
| `:350` | `auth.updateUser({password})` (sessão de recuperação) | `POST /auth/password/reset` `{token,password}` (recuperação) e `PATCH /auth/me/password` `{currentPassword,newPassword}` (logado) |
| `:239,244,356` | `onAuthStateChange`, `getSession`, `getUser` | `POST /auth/refresh` (cookie) no boot + `GET /auth/me` -> `{id,email,fullName,avatarUrl,provider,emailVerified,createdAt,isMaster,ownedTenantIds[]}`. Eventos `PASSWORD_RECOVERY` (`:240`) viram o fluxo `/login?mode=recovery&token=` |
| `:150-171` | 3 queries diretas: `tenant_members` (owner), `master_admins`, `profiles` | **Colapsar** em `GET /auth/me` (acima). Remove o hack "tabela pode não existir" (`:156-165`) |
| `:186` | `from('tenants').select('id')` (master carrega todos) | `GET /master/accounts` ou `GET /tenants?scope=all` (somente master); não carregar tudo no login |
| `src/pages/Admin.tsx:29` | `rpc('admin_exists')` | **Legado, remover** (ver §3) |
| `Admin.tsx:36-37` | `signUp/signInWithPassword` com `ADMIN_EMAIL` fixo (`:17`) | idem — legado |
| `Admin.tsx:235-242` | `auth.getUser`, `rpc('has_role',{admin})`, `onAuthStateChange` | idem — legado |
| `Admin.tsx:255` | `auth.signOut()` | idem — legado |

Também: `AuthContext.tsx:2` importa tipos `Session, User` do SDK; `AuthCallback.tsx` comenta que "supabase-js processa `?code=`" (`:7-9`, `:53-56`) — reescrever para ler tokens/erros da API.

### 2.3 Workspace do dono (`SaasContext.tsx`)
| Linha | Chamada | Endpoint |
|---|---|---|
| `:225-229` | 5x `from(...).select('*').in('tenant_id', ids)` (tenants, tenant_settings, tenant_services, tenant_professionals, tenant_appointments) | `GET /tenants/mine` -> `[{tenant, settings, services[], professionals[]}]` e `GET /tenants/:id/appointments?from=&to=&status=` (paginado; hoje carrega **todos** os agendamentos históricos) |
| `:373` | `rpc('get_public_tenant_page',{_slug})` | `GET /public/tenants/:slug` (sem auth) -> `{tenant:{id,slug,name,segment,phone,logoUrl,primaryColor,siteStyle,bio,address,plan,trialEndsAt,createdAt},settings:{...},services:[...],professionals:[...],canBook:boolean}`; `404` se slug inexistente (hoje `null`). `canBook` = regra de acesso (`tenant_has_access`, hoje no banco) |
| `:455` | `rpc('find_tenant_appointments',{_tenant_id,_phone})` | `GET /public/tenants/:id/appointments?phone=` -> `[{id,clientName,serviceName,date,time}]`. Segurança: telefone como único segredo -> rate-limit e retornar só futuros ativos |
| `:476` | `rpc('change_tenant_appointment',{_appointment_id,_phone,_cancel,_new_date,_new_time})` | `PATCH /public/appointments/:id` `{phone, action:'cancel'}` ou `{phone, date, time}` -> `204`. Erros `slot_taken`, `too_late` (regra 2h hoje só no front: `slots.ts canClientChange`, e nem é usada no fluxo novo) |
| `:501` | `from('tenant_settings').upsert({tenant_id,...settings,updated_at})` | `PUT /tenants/:id/settings` body `BusinessSettings` -> `200 settings` |
| `:536` | `from('tenants').update({name,phone,email,logo_url,primary_color,site_style,bio,address})` | `PATCH /tenants/:id` (campos parciais) -> `200 tenant` |
| `:550` | `from('tenant_services').insert(...)` | `POST /tenants/:id/services` `{name,description,durationMinutes,price,maxCapacity,active}` -> `201 service` (a API calcula `sortOrder`; hoje o front calcula em `:558`) |
| `:578` | `from('tenant_services').update(...)` | `PATCH /tenants/:id/services/:serviceId` |
| `:622` | `from('tenant_services').delete()` (cascade em agendamentos, `:620`) | `DELETE /tenants/:id/services/:serviceId` -> `204` (documentar cascata ou exigir `?force=true`) |
| `:641` | `from('tenant_professionals').insert` | `POST /tenants/:id/professionals` |
| `:670` | `.update` | `PATCH /tenants/:id/professionals/:proId` |
| `:687` | `.delete` | `DELETE /tenants/:id/professionals/:proId` |
| `:766` | `rpc('get_tenant_occupied_slots',{_tenant_id,_date,_service_id,_professional_id})` -> `string[]` | `GET /public/tenants/:id/availability?date=&serviceId=&professionalId=` -> `{slots:[{time,remaining}]}` — **mover `generateSlots`/`isPastSlot` para o servidor** (hoje o cliente gera a grade e subtrai ocupados: regra de negócio duplicada) |
| `:801` | `rpc('get_tenant_day_availability', ...)` -> `number` | `GET /public/tenants/:id/availability/day?date=&serviceId=` -> `{remaining:number}` (ou mesmo endpoint acima conforme `bookingMode`) |
| `:846` | `rpc('book_tenant_appointment',{_tenant_id,_service_id,_professional_id,_name,_phone,_service_name,_date,_time,_price})` -> `uuid` | `POST /public/tenants/:id/appointments` `{serviceId,professionalId?,clientName,clientPhone,date,time}` -> `201 Appointment`. **Não aceitar `serviceName` e `price` do cliente** (hoje enviados em `:852,:855`: o preço pode ser adulterado) |
| `:929` | `rpc('update_tenant_appointment',{_appointment_id,_status:'cancelled'})` | `PATCH /tenants/:id/appointments/:apptId` `{status:'cancelled'}` (dono) |
| `:945` | `rpc('update_tenant_appointment',{..._date,_time})` | mesmo endpoint `{date,time}` |
| (não há hoje) | status `completed` existe no tipo mas não há ação na UI | `PATCH .../appointments/:id {status:'completed'}` |

### 2.4 Onboarding, logo, billing, master
| Arquivo:linha | Chamada | Endpoint |
|---|---|---|
| `Onboarding.tsx:272` | `rpc('create_tenant_with_owner', 16 args)` -> `uuid` | `POST /tenants` `{name,phone,slug,segment,primaryColor,siteStyle,settings:{openTime,closeTime,openWeekdays,bookingMode,lunchStart,lunchEnd},firstService:{name,price,durationMinutes,maxCapacity}}` -> `201 {tenant,...}`; erro `slug_already_exists` (409). Adicionar `GET /tenants/slug-available?slug=` (hoje stub `isSlugTaken=false` `:223`). Regra de almoço por segmento (`:283-284`) deve ir para o servidor |
| `lib/tenant-logo.ts:85` | `storage.from('tenant-logos').upload(path,file,{cacheControl,contentType,upsert:false})` | `POST /tenants/:id/logo` `multipart/form-data` (`file`) -> `200 {logoUrl}`; servidor valida mime/2MB (hoje só no cliente, `:7-9, :19-27`), grava no disco/volume Docker e serve em `/uploads/...` |
| `tenant-logo.ts:95` | `getPublicUrl(path)` | URL devolvida pela API |
| `tenant-logo.ts:103` | `storage.remove([path])` (órfãos) | `DELETE /tenants/:id/logo` -> `204` (servidor apaga o arquivo e zera `logo_url` atomicamente; elimina os 3 estágios `upload/database/cleanup` de rollback no cliente: `AdminDashboard.tsx:272-309`, `Onboarding.tsx:299-318`). `tenantLogoPathFromUrl` (`:76-83`) depende do formato `/object/public/tenant-logos/` do Supabase |
| `lib/billing.ts:108` | `functions.invoke('create-checkout',{tenantId,plan,method,taxId})` + extração manual de `error.context.json()` (`:116-128`) | `POST /billing/checkout` `{tenantId,plan,method,taxId?}` -> `200 {url,checkoutId,customerId,plan,method}`. `supabase/functions/create-checkout` + `abacatepay-webhook` + `billing-cron` + `workers/billing-cron.ts` migram para a API (webhook `POST /webhooks/abacatepay`; cron no Node). `completionUrl` = `${SITE_URL}/admin?billing=return` (consumido em `AdminDashboard.tsx:135-140`) |
| `MasterDashboard.tsx:87` | `rpc('master_list_accounts')` | `GET /master/accounts` -> `MasterAccountRow[]` (campos de `types/saas.ts:57-73`) |
| `:88` | `rpc('master_list_users')` | `GET /master/users` -> `MasterUserRow[]` (`types/saas.ts:75-83`) |
| `:144` | `rpc('master_set_subscription',{_tenant_id,_plan,_status,_trial_ends_at})` | `PATCH /master/tenants/:id/subscription` `{plan,status,trialEndsAt?}` |
| `:202` | `rpc('master_set_tenant_owner',{_tenant_id,_email})` | `PUT /master/tenants/:id/owner` `{email}`; erro `user_not_found` |
| `:231` | `rpc('master_delete_tenant')` | `DELETE /master/tenants/:id` |
| `:254` | `rpc('master_set_master',{_user_id,_enabled})` | `PUT /master/users/:id/master` `{enabled}`; erro `last_master` |
| `:296` | `rpc('master_delete_user')` -> `{deleted_tenants}` | `DELETE /master/users/:id` -> `200 {deletedTenants}`; erros `cannot_delete_self`, `cannot_delete_master`, `user_not_found` |

### 2.5 Fluxo legado "single-tenant" (rota `/legacy-nails`, `App.tsx:73`)
Toda esta cadeia usa tabelas/RPCs antigas (`appointments`, `blocked_dates`, `services`, `business_settings`, `user_roles`):
| Arquivo:linha | Chamada |
|---|---|
| `components/ScheduleButton.tsx:54` | `rpc('book_appointment')` |
| `components/RescheduleDialog.tsx:32,48,62` | `rpc('find_my_appointment' / 'reschedule_appointment' / 'cancel_appointment')` |
| `components/DateSelector.tsx:17` | `from('blocked_dates').select('date')` |
| `components/ClientForm.tsx:15` | `from('services').select('name')` |
| `hooks/use-available-times.ts:15` | `rpc('get_occupied_times')` |
| `hooks/use-business-settings.ts:8` | `from('business_settings')` |
| `pages/Admin.tsx:29-255`, `components/AppointmentsTab.tsx:17,37,45` | auth + CRUD legados (inalcançáveis) |

**Recomendação: não migrar.** Equivale ao tenant `laryssa-nails` (já existe em `mock-data.ts:10`, e a landing aponta para os demos). Remover a rota `/legacy-nails` e toda a cadeia (§3) elimina ~12 endpoints.

### 2.6 Resumo do contrato mínimo da API (MVP)
`auth`: register, login, refresh, logout, me, google start/callback, resend-confirmation, password forgot/reset, me/password (10).
`tenants`: POST /tenants, GET /tenants/mine, PATCH /tenants/:id, PUT settings, CRUD services (4), CRUD professionals (4), logo POST/DELETE, appointments GET/PATCH, slug-available (≈17).
`public`: GET tenant page, availability (slots + day), POST appointment, GET/PATCH appointments por telefone (5).
`billing`: checkout + webhook (2). `master`: accounts, users, subscription, owner, delete tenant, set master, delete user (7).

---

## 3. Código morto / não usado (com evidência)

Alcançabilidade calculada a partir de `src/main.tsx`. Cada item abaixo foi confirmado com grep (`from '...Nome'`, `import(`) sem importadores fora de arquivos igualmente inalcançáveis.

### 3.1 Arquivos inalcançáveis (podem ser apagados)
| Arquivo | Linhas | Evidência |
|---|---|---|
| `src/pages/Admin.tsx` | 269 | não está em `App.tsx` (rotas `:25-85`); só `App.tsx` importa páginas; único consumidor é ele mesmo. Admin legado com `ADMIN_EMAIL` fixo `:17` |
| `src/components/AppointmentsTab.tsx` | 73 | único importador: `Admin.tsx:14` (inalcançável) |
| `src/components/RevenueChart.tsx` | 90 | `grep -rn RevenueChart src` só acha a própria definição; único consumidor de `recharts` |
| `src/components/landing/BookingDemo.tsx` | 499 | 0 importadores (`LandingPage.tsx:35-39` importa só BrandMark/ProductPreview/MotionReveal/AnimatedCount/TestimonialsCarousel) |
| `src/components/landing/PhonePreview.tsx` | 42 | 0 importadores |
| `src/components/landing/Reveal.tsx` | 55 | 0 importadores; duplica `MotionReveal.tsx` (Reveal = IntersectionObserver, MotionReveal = framer-motion; só o segundo é usado) |
| `src/App.css` | 42 | nenhum `import './App.css'` (sobra do template Vite: `#root{max-width:1280px;text-align:center}` etc.) |
| `src/components/ui/use-toast.ts` | 3 | reexporta `@/hooks/use-toast`; todos importam direto de `@/hooks/use-toast` (`ScheduleButton.tsx:5`, `RescheduleDialog.tsx:9`, `toaster.tsx:1`) |
| `src/hooks/use-mobile.tsx` | 19 | único importador: `ui/sidebar.tsx:6` (inalcançável) |
| `src/lib/slots.test.ts` | 26 | usa `bun:test` com `@ts-expect-error`; não há script `test` no `package.json` nem vitest. Não é código morto, mas **é o único teste e não é executável pelo fluxo atual** (ver §5) |

### 3.2 Componentes `ui/` shadcn sem uso (31 arquivos, ~3,9 mil linhas)
Em uso (alcançáveis): `badge, button, calendar, card, dialog, dropdown-menu, input, label, radio-group, select, sheet, sonner, table, tabs, toast, toaster, tooltip`.
**Sem importadores**: `accordion` (a Landing importa `@radix-ui/react-accordion` direto, `LandingPage.tsx:3`), `alert-dialog`, `alert`, `aspect-ratio`, `avatar`, `breadcrumb`, `carousel`, `chart`, `checkbox`, `collapsible`, `command`, `context-menu`, `drawer`, `form`, `hover-card`, `input-otp`, `menubar`, `navigation-menu`, `pagination`, `popover`, `progress`, `resizable`, `scroll-area`, `separator`, `sidebar` (761 linhas), `skeleton`, `slider`, `switch`, `textarea`, `toggle`, `toggle-group`. (`separator`, `skeleton` e `use-mobile` só são importados por `sidebar.tsx`.)

### 3.3 Dependências do `package.json` sem uso real
Verificado por varredura de strings de import em `src/`, configs e `workers/`.
- **Sem nenhum uso**: `zod`, `@hookform/resolvers`, `@tailwindcss/typography` (não está em `tailwind.config.ts:122`, `plugins: [tailwindcssAnimate]`; nenhuma classe `prose` em `src`), `drizzle-orm` (`drizzle/schema.ts` é um stub "auto-generated and intentionally left blank").
- **Só usadas por arquivos inalcançáveis** (saem junto com os `ui/` mortos): `@radix-ui/react-{alert-dialog,aspect-ratio,avatar,checkbox,collapsible,context-menu,hover-card,menubar,navigation-menu,popover,progress,scroll-area,separator,slider,switch,toggle,toggle-group}`, `cmdk`, `embla-carousel-react`, `input-otp`, `react-hook-form`, `react-resizable-panels`, `recharts`, `vaul`.
- **A remover pela migração**: `@supabase/supabase-js`, `lovable-tagger`, `drizzle-kit` + `drizzle-orm` + `postgres` (dev; só `drizzle.config.ts` com `LOVABLE_DB_MIGRATION_URL`).
- **`next-themes`**: usado apenas por `ui/sonner.tsx:1`, **sem `ThemeProvider`** em lugar nenhum => sempre devolve o tema padrão; o tema real do admin é custom (`AdminDashboard.tsx:40-119`). Remover e passar `theme` direto ao Sonner.
- `date-fns`, `framer-motion`, `lucide-react`, `react-day-picker`, `class-variance-authority`, `clsx`, `tailwind-merge`, `sonner`, `@tanstack/react-query` (ver §5: instalado e provido em `App.tsx:21` mas **nenhum** `useQuery/useMutation` no projeto) estão ok.
- `packageManager: bun@1.4.4` coexiste com `package-lock.json` e `bun.lockb`: dois lockfiles.

### 3.4 Exports/símbolos sem uso externo
`lib/demo.ts`: `DEMO_TENANT_ID_PREFIX`, `isDemoTenantId` (só usados dentro do próprio arquivo); `lib/tenant-logo.ts`: `TENANT_LOGO_BUCKET`, `TENANT_LOGO_MAX_BYTES`, `tenantLogoPathFromUrl` (exports internos); tipos `BillingPlanInfo`, `CheckoutResult`, `LandingSegment`, `PersonalizationExample`, `Testimonial`, `PublicBookingWorkspace`, `PublicAppointmentLookup`; `hooks/use-toast.ts:reducer`; `MotionReveal.tsx:motionItemVariants`. Baixo risco; limpar só o `export`.
Duplicações exatas de tipo/função: `BusinessSettings` em `lib/slots.ts:1-10` **e** `types/saas.ts:4-13`; `digitsOnly` em `lib/phone.ts:3` **e** `lib/billing.ts:46`; `value.replace(/\D/g,'')` reimplementado em ≥8 pontos (`SaasContext.tsx:867,878`, `AdminDashboard.tsx:262`, `PublicBooking.tsx:288,547,589`, `RescheduleDialog.tsx:94`, `BillingDialog.tsx:61`); luminância/contraste em `Onboarding.tsx:145-153` e `PublicBooking.tsx:58-64`; status de assinatura bloqueada em `AdminDashboard.tsx:156` e `ProtectedRoute.tsx` (bloco `subscription_status === 'expired'...`).

### 3.5 Cadeia legada single-tenant (alcançável, mas obsoleta)
Rota `App.tsx:73` `/legacy-nails` -> `pages/Index.tsx` -> `components/{Header (texto fixo "laryssaresende.nails", Header.tsx:16-18), SchedulingForm, ClientForm, DateSelector, TimeSelector, ScheduleSummary, ScheduleButton, RescheduleDialog, BusinessHours}` + `contexts/ScheduleContext.tsx` + `hooks/use-available-times.ts` + `hooks/use-business-settings.ts` (+ `Header.tsx:11` linka para `/admin`). Só essa cadeia usa o segundo sistema de toast (`@/hooks/use-toast` + `ui/toaster` + `ui/toast`, `App.tsx:1,23`), e `lib/slots.ts:canClientChange`. Excluindo a cadeia, resta apenas o Sonner (`sonner` já usado em todo o resto) — `hooks/use-toast.ts` (191 linhas), `ui/toast.tsx` (127), `ui/toaster.tsx` (33), `@radix-ui/react-toast` saem juntos.

### 3.6 NÃO é código morto (cuidado)
- `lib/mock-data.ts` (275 linhas): **em uso** por `SaasContext.tsx:11-16,167-198` — alimenta o modo demo (`tenant-nails-1`, `barber-2`, `gym`... prefixo `tenant-`, `lib/demo.ts:1`), usado por `LandingPage` (links de demo), `DemoBar`, `DemoAdminDashboard` e `PublicBooking.tsx:193`. Ao migrar, mantê-lo **dentro de um adapter de demo** (`features/demo/`), não no provider real. Atenção: `trial_ends_at` calculado na carga do módulo (`mock-data.ts:25`), não por render.
- `lib/logo-draft.ts` (IndexedDB `agendou-onboarding`, `Onboarding.tsx` imports): uso real (rascunho de logo antes do cadastro). Mantém-se, mas nome do DB mostra marca antiga ("agendou").
- `integrations/supabase/*`: usados, mas todos saem na migração.

---

## 4. Estrutura de pastas proposta e mapeamento

```
src/
  app/            main.tsx, App.tsx, providers.tsx (QueryClient, Auth, Router, Toaster), routes.tsx, guards/
  features/
    auth/         api/ components/ hooks/ lib/ pages/
    landing/      components/ config/ pages/
    onboarding/   api/ components/ hooks/ lib/ pages/
    workspace/    api/ hooks/            (tenant atual do dono; useWorkspace)
    admin/        components/ hooks/ pages/   (shell, header, sidebar, tema)
    appointments/ api/ components/ hooks/     (agenda do dia, card, cancelar/reagendar)
    services/     api/ components/ hooks/
    team/         api/ components/ hooks/
    settings/     api/ components/ hooks/     (horários + info + logo)
    public-booking/ api/ components/ hooks/ lib/ pages/
    billing/      api/ components/ lib/ pages/   (planos, checkout, banner)
    master/       api/ components/ hooks/ pages/
    demo/         adapter em memória, mock-data, DemoBar, DemoAdminPage
  shared/
    ui/           shadcn em uso (17 componentes)
    lib/          http.ts, utils.ts (cn), phone.ts, money.ts, slots.ts, theme/color.ts, tenant-logo validation
    hooks/        use-toast? (não: só sonner), useDebounce, useDocumentTheme
    config/       brand.ts, contact.ts
    types/        (re-export dos tipos gerados do OpenAPI)
```

Mapeamento arquivo atual -> novo:

| Atual | Novo |
|---|---|
| `src/main.tsx`, `src/App.tsx` | `src/app/main.tsx`, `src/app/App.tsx` + `app/routes.tsx` (+ `React.lazy` por página: hoje o bundle é único, inclui Landing 1,1k linhas + Master para todos) |
| `components/ProtectedRoute.tsx` | `app/guards/{ProtectedRoute,AdminGuard,MasterGuard}.tsx` + `features/billing/lib/subscription.ts` |
| `contexts/AuthContext.tsx` | `features/auth/context/AuthProvider.tsx` + `features/auth/api/authApi.ts` + `features/auth/lib/{authErrors,redirect}.ts` |
| `contexts/SaasContext.tsx` | **dividido** (§1.1): `features/workspace/{api,hooks}`, `features/{services,team,settings,appointments}/api`, `features/public-booking/api`, `features/demo/` |
| `contexts/ScheduleContext.tsx` | **apagar** (legado) |
| `pages/LandingPage.tsx` | `features/landing/pages/LandingPage.tsx` + `components/*` |
| `config/landing.ts` | `features/landing/config/landing.ts` |
| `components/landing/{BrandMark,ProductPreview,MotionReveal,AnimatedCount,TestimonialsCarousel}.tsx` | `features/landing/components/` |
| `components/landing/{BookingDemo,PhonePreview,Reveal}.tsx` | apagar |
| `pages/Onboarding.tsx`, `components/TenantLogoField.tsx`, `lib/logo-draft.ts` | `features/onboarding/pages/OnboardingPage.tsx`, `features/settings/components/TenantLogoField.tsx` (compartilhado: `shared/ui` ou `features/settings`), `features/onboarding/lib/logoDraft.ts` |
| `pages/LoginPage.tsx`, `pages/AuthCallback.tsx`, `components/icons/GoogleIcon.tsx` | `features/auth/pages/{LoginPage,AuthCallbackPage}.tsx`, `features/auth/components/GoogleIcon.tsx` |
| `pages/AdminDashboard.tsx` | `features/admin/pages/AdminDashboardPage.tsx` (+ abas) |
| `pages/DemoAdminDashboard.tsx`, `components/DemoBar.tsx`, `lib/demo.ts`, `lib/mock-data.ts` | `features/demo/` |
| `components/admin/{AdminHeader,AdminSidebar,AdminTabsNav,tabs.ts,BookingLinkBanner,AdminMetrics}.tsx` | `features/admin/components/` |
| `components/admin/{AgendaDay,AppointmentCard}.tsx` | `features/appointments/components/` |
| `components/admin/ServiceDurationField.tsx` | `features/services/components/` |
| `pages/PublicBooking.tsx` | `features/public-booking/pages/PublicBookingPage.tsx` |
| `components/public-booking/*` | `features/public-booking/components/*` |
| `pages/PlansPage.tsx`, `components/{BillingBanner,BillingDialog}.tsx`, `lib/billing.ts` | `features/billing/pages/PlansPage.tsx`, `features/billing/components/*`, `features/billing/{plans.ts,api/checkout.ts}`, validadores CPF/CNPJ `shared/lib/taxId.ts` |
| `pages/MasterDashboard.tsx` | `features/master/pages/MasterDashboardPage.tsx` + `components/*` + `api/*` |
| `pages/NotFound.tsx` | `app/NotFound.tsx` |
| `lib/{utils,phone,slots}.ts` | `shared/lib/` (slots: grade e disponibilidade devem migrar também para o servidor; manter só formatação/preview no front) |
| `lib/tenant-logo.ts` | `features/settings/api/logo.ts` (upload/remove) + validação em `shared/lib/` |
| `config/{brand,contact}.ts` | `shared/config/` |
| `types/saas.ts` | `shared/types/` (preferencialmente gerado do OpenAPI) |
| `components/ui/*` (17 em uso) | `shared/ui/` |
| `hooks/use-toast.ts` + `ui/{toast,toaster,use-toast}` | apagar (ficar só com Sonner) |
| `Header, SchedulingForm, ClientForm, DateSelector, TimeSelector, ScheduleSummary, ScheduleButton, RescheduleDialog, BusinessHours, AppointmentsTab, RevenueChart` | apagar (legado/morto) |
| `integrations/supabase/*` | apagar; `shared/lib/http.ts` assume |
| `pages/Index.tsx`, `pages/Admin.tsx` | apagar |

Ajustes de configuração acompanhando: aliases em `tsconfig.json`/`tsconfig.app.json`/`vite.config.ts` (`@/app`, `@/features`, `@/shared`, hoje só `@/*`); `eslint.config.js`: adicionar regra `no-restricted-imports` (feature não importa de outra feature, só de `shared`); `components.json` aliases `ui -> @/shared/ui`, `utils -> @/shared/lib/utils`; `.env.example`: trocar `VITE_SUPABASE_*` por `VITE_API_URL`; `vite.config.ts`: proxy `/api -> http://localhost:<porta>` em dev e remoção de `lovable-tagger`; `vercel.json`/`wrangler.jsonc` (rewrite SPA hoje; `wrangler.jsonc:main` aponta para `workers/billing-cron.ts` -> sai com o cron migrando para o Node).

---

## 5. Problemas de padrões

1. **Data fetching sem react-query.** `QueryClientProvider` existe (`App.tsx:21`) mas há **zero** `useQuery/useMutation` no `src/`. Todo fetch é `useEffect + useState + flag active` repetido (`PublicBooking.tsx:187-312`, `MasterDashboard.tsx:83-110`, `SaasContext.tsx:185-340`, `use-available-times.ts`, `use-business-settings.ts`, `DateSelector.tsx:17`, `ClientForm.tsx:15`). Faltam cache, dedupe, invalidação (hoje fazem `await loadData()` manual: `MasterDashboard.tsx:158-159`) e contadores `slotVersion/dayVersion` manuais (`PublicBooking.tsx:119-120, 406-424`) que o `invalidateQueries` resolveria.
2. **Estado global gigante + estado derivado duplicado.** `SaasContext` guarda cópias de tudo e filtra por `currentTenant` (`:486-495`); formulários do admin copiam `currentTenant` em 9 estados e re-sincronizam em efeito (`AdminDashboard.tsx:96-132`) — o padrão correto é `react-hook-form` (já instalado, sem uso) com `values`.
3. **Dois sistemas (real x demo) no mesmo código.** Ramos `isRemoteTenant` em 12 funções do contexto e em 6 pontos de `PublicBooking`; `isRemoteTenant` decide por regex de UUID (`SaasContext.tsx:161,497`), frágil. Demo persiste dados em `localStorage` sem versionamento além de `_v1`, com merge por id (`:138`).
4. **Lógica de negócio e segurança no cliente.** Preço e nome do serviço enviados pelo cliente no booking (`SaasContext.tsx:852,855`); regra de capacidade replicada localmente (`:877-902`); geração de grade de horários e filtro de passados no navegador (`slots.ts`, `SaasContext.tsx:775`, relógio do cliente); regra de acesso por trial calculada no cliente (`AdminDashboard.tsx:164-166`, `ProtectedRoute.tsx`) — a API deve ser a fonte da verdade (`canBook`, `isBlocked`). Regra "cancelar até 2h antes" (`slots.ts:canClientChange`) existe mas só no fluxo legado.
5. **Tipagem fraca.** `tsconfig.json`/`tsconfig.app.json`: `strict:false`, `strictNullChecks:false`, `noImplicitAny:false` (`tsconfig.json:12-19`, `tsconfig.app.json:23-27`); ESLint desliga `no-unused-vars` (`eslint.config.js:~24`). `types.ts` é editado à mão e diverge do banco real; `get_public_tenant_page` devolve `Json` e é validado por parser manual de 80 linhas (`SaasContext.tsx:372-452`) em vez de schema. `types/saas.ts` mistura `snake_case` de banco no domínio do front (`tenant_id`, `trial_ends_at`, `client_phone` com mapeamento `phone -> client_phone` em `:301`). Casts: `as SegmentType/SiteStyle/Tenant['plan']` em `SaasContext.tsx:243-252`. Faltam `null` vs `undefined` consistentes (`logo_url?: string | null`).
6. **Erros por substring de mensagem.** `message.includes('slug_already_exists')` (`Onboarding.tsx:292`), regex `/slot_taken|preenchido por outro cliente|lotado|conflito/i` (`PublicBooking.tsx:510`, mistura códigos do banco com textos em PT do mock), `friendlyAuthError` (`AuthContext.tsx:39-66`, strings do GoTrue), `FRIENDLY_LOGO_ERRORS` (`tenant-logo.ts:~34-40`, regex de mensagens do Supabase Storage). Migrar para `ApiError{status,code}` e um mapa `code -> mensagem` único.
7. **UX/acessibilidade pontual.** `confirm()`/`window.prompt()` em 9 pontos (listados na análise 1.x; `MasterDashboard.tsx:195,221,286`, `AdminDashboard.tsx:457,540`, `AgendaDay.tsx:142`, `PublicBooking.tsx:814`); usar `AlertDialog` (hoje o componente existe mas está sem uso). `window.location.reload()` como retry (`ProtectedRoute.tsx:132`). `setTimeout` de 1,4 s para abrir WhatsApp (`PublicBooking.tsx:560`) sofre bloqueio de pop-up (aberto fora do gesto do usuário).
8. **Duplicação.** Ver §3.4 (BusinessSettings x2, digitsOnly x2 + 8 regex, luminância x2, status de assinatura x2); estruturas de loading `<Loader2 role="status">` repetidas 4x em `ProtectedRoute.tsx` (`:30-37, :82-89, :119-126, ...`); cartões de erro idênticos 3x; `handleLogout` idêntico em `AdminDashboard.tsx:181-188` e `MasterDashboard.tsx:~311`; `formatPrice` (`Onboarding.tsx:112`) vs `formatBRL` (`billing.ts:41`) vs `currency` (`MasterDashboard.tsx:50`).
9. **Performance/bundle.** Sem code-splitting (`App.tsx:7-17` imports estáticos de todas as páginas, incluindo 1,1k linhas da landing e `framer-motion` para todos); `AuthProvider` -> `SaasProvider` envolvem rotas públicas e a landing (carrega o mock-data e dispara queries mesmo para visitantes de `/:slug`); 4 efeitos de `localStorage.setItem(JSON.stringify(...))` a cada mudança de lista (`SaasContext.tsx:343-357`); `getAvailableSlots` (`:693`) é recalculado a cada render; contexto sem `useMemo` no `value` do `SaasProvider` (`:1002`) -> re-render global (o `AuthProvider` usa `useMemo`, o `SaasProvider` não).
10. **Rotas.** `/:slug` (`App.tsx:79`) captura qualquer segmento único: `/login`, `/planos` etc. só funcionam porque vêm antes; novas rotas de 1 segmento colidem com slugs de tenants -> reservar slugs (lista de reservados na API: `login, admin, master, planos, onboarding, demo, agendar, api, auth, legacy-nails`). `Onboarding` não tem guard e o rascunho vai por `sessionStorage` + `state.from` (acoplamento por convenção de strings: `'onboarding_draft_v1'` repetido em 5 arquivos, `'auth_next'` em 3).
11. **Branding/hardcodes.** Marcas misturadas: `agendou.app` (`Onboarding.tsx:446`), `agendaresolvida` (`brand.ts`), `laryssaresende.nails` (`Header.tsx:16`), DB `agendou-onboarding` (`logo-draft.ts:1`), e-mail/WhatsApp reais em `config/contact.ts:1-8` (dados pessoais comitados; mover para env/config do servidor ou aceitar como conteúdo público consciente). `Admin.tsx:17` e `mock-data.ts` contêm e-mails/telefones reais de terceiros.
12. **Testes.** Um único teste (`lib/slots.test.ts`) em `bun:test`, sem script em `package.json`. Ao mover a lógica de slots para a API, trazer o teste junto e adotar `vitest` (já usa Vite) para `shared/lib` + hooks.
13. **Rotas de dados sensíveis.** `find_tenant_appointments` autoriza só por telefone (`SaasContext.tsx:455`); `getTenantBySlug` esconde tenants UUID de não donos só no cliente (`:365-370`). Na API, autorização sempre no servidor.

---

## 6. Ordem sugerida de execução (frontend)

1. Criar `shared/lib/http.ts` + `ApiError` + schemas/tipos do contrato (OpenAPI).
2. Remover o morto (§3.1, §3.2, §3.5) — reduz ~7 mil linhas e ~25 deps antes de refatorar.
3. Extrair `features/auth` -> `GET /auth/me`; trocar guards.
4. Extrair `features/public-booking` (maior valor, sem auth) com react-query; mover slots para o servidor.
5. Quebrar `SaasContext` em hooks por feature; isolar demo em adapter.
6. Dividir páginas grandes (Onboarding, Admin, Master, Landing) por feature + `React.lazy`.
7. Ligar `strict`/`strictNullChecks` por pasta (`features/*` novas) e reativar `no-unused-vars`.
