import React, { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CalendarDays,
  Crown,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  UserCog,
} from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { errorMessage } from '@/shared/lib/errors';
import { useCurrentTenant } from '@/features/workspace/hooks/useWorkspace';
import type { MasterAccountRow, MasterUserRow, PlanId, SubscriptionStatus } from '@/shared/types/domain';
import { useMasterAccounts, useMasterMutations, useMasterUsers } from '../hooks/useMaster';
import { TypedConfirmDialog } from '../components/TypedConfirmDialog';

const PLAN_OPTIONS: { value: NonNullable<MasterAccountRow['plan']>; label: string }[] = [
  { value: 'basic', label: 'Básico' },
  { value: 'pro', label: 'Pro' },
  { value: 'enterprise', label: 'Enterprise' },
];

const STATUS_OPTIONS: { value: NonNullable<MasterAccountRow['status']>; label: string }[] = [
  { value: 'trial', label: 'Em teste' },
  { value: 'active', label: 'Ativa' },
  { value: 'past_due', label: 'Pagamento atrasado' },
  { value: 'expired', label: 'Expirada' },
  { value: 'canceled', label: 'Cancelada' },
];

const isMasterRow = (row: MasterUserRow) => row.platformRole === 'master';

const dateLabel = (value: string | null | undefined) =>
  value ? format(new Date(value), 'dd/MM/yyyy', { locale: ptBR }) : '—';

const statusBadge = (status: MasterAccountRow['status']) => {
  switch (status) {
    case 'active':
      return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">Ativa</Badge>;
    case 'trial':
      return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20">Em teste</Badge>;
    case 'past_due':
      return <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20">Atrasada</Badge>;
    case 'canceled':
      return <Badge className="bg-destructive/10 text-destructive border-destructive/20">Cancelada</Badge>;
    default:
      return <Badge variant="outline">Expirada</Badge>;
  }
};

type Pending =
  | { kind: 'owner'; account: MasterAccountRow }
  | { kind: 'tenant'; account: MasterAccountRow }
  | { kind: 'user'; row: MasterUserRow }
  | null;

const MasterDashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { setCurrentTenantId } = useCurrentTenant();
  const navigate = useNavigate();
  const accountsQuery = useMasterAccounts();
  const usersQuery = useMasterUsers();
  const mutations = useMasterMutations();

  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const loading = accountsQuery.isFetching || usersQuery.isFetching;
  const error = accountsQuery.isError || usersQuery.isError
    ? errorMessage(accountsQuery.error ?? usersQuery.error, 'Não foi possível carregar os dados do painel master.')
    : null;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [pending, setPending] = useState<Pending>(null);

  const loadData = useCallback(async () => {
    await Promise.all([accountsQuery.refetch(), usersQuery.refetch()]);
  }, [accountsQuery, usersQuery]);

  const stats = useMemo(() => {
    const active = accounts.filter((account) => account.status === 'active').length;
    const trial = accounts.filter((account) => account.status === 'trial').length;
    const appointments = accounts.reduce((total, account) => total + (Number(account.appointmentsCount) || 0), 0);
    return { active, trial, appointments };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return accounts;
    return accounts.filter((account) =>
      [account.name, account.slug, account.ownerEmail, account.ownerName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [accounts, search]);

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    if (!term) return users;
    return users.filter((row) =>
      [row.email, row.name].some((value) => value.toLowerCase().includes(term)),
    );
  }, [users, userSearch]);

  /** Executa uma ação de master com busy/toast padronizados; erros usam o código estável da API. */
  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      await action();
      toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const applySubscription = (
    account: MasterAccountRow,
    patch: { plan?: PlanId; status?: SubscriptionStatus; trialEndsAt?: string },
  ) =>
    run(
      account.id,
      () => mutations.setSubscription.mutateAsync({
        tenantId: account.id,
        plan: patch.plan ?? account.plan,
        status: patch.status ?? account.status,
        trialEndsAt: patch.trialEndsAt,
      }),
      `Conta "${account.name}" atualizada.`,
    );

  const handlePlanChange = (account: MasterAccountRow, plan: PlanId) => {
    const status = account.status === 'trial' ? 'active' : account.status;
    void applySubscription(account, { plan, status });
  };

  const handleStatusChange = (account: MasterAccountRow, status: SubscriptionStatus) => {
    void applySubscription(account, { status });
  };

  const extendTrial = (account: MasterAccountRow, days: number) => {
    const currentEnd = account.trialEndsAt ? Date.parse(account.trialEndsAt) : NaN;
    const base = Math.max(Date.now(), Number.isNaN(currentEnd) ? Date.now() : currentEnd);
    const next = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();
    void applySubscription(account, { status: 'trial', trialEndsAt: next });
  };

  const openPanel = (account: MasterAccountRow) => {
    setCurrentTenantId(account.id);
    navigate('/admin');
  };

  const transferOwner = (account: MasterAccountRow) => setPending({ kind: 'owner', account });
  const deleteTenant = (account: MasterAccountRow) => setPending({ kind: 'tenant', account });

  const toggleMaster = (row: MasterUserRow) => {
    if (row.id === user?.id) {
      toast.error('Você não pode remover seu próprio acesso master.');
      return;
    }
    void run(
      row.id,
      () => mutations.setMaster.mutateAsync({ userId: row.id, enabled: !isMasterRow(row) }),
      isMasterRow(row) ? 'Acesso master removido.' : 'Acesso master concedido.',
    );
  };

  const deleteUser = (row: MasterUserRow) => {
    if (row.id === user?.id) {
      toast.error('Você não pode excluir a própria conta.');
      return;
    }
    if (isMasterRow(row)) {
      toast.error('Remova o acesso master antes de excluir este usuário.');
      return;
    }
    setPending({ kind: 'user', row });
  };

  const confirmPending = async (value: string) => {
    if (!pending) return;
    const current = pending;
    setPending(null);
    if (current.kind === 'owner') {
      await run(current.account.id, () => mutations.setOwner.mutateAsync({ tenantId: current.account.id, email: value }), 'Propriedade transferida.');
    } else if (current.kind === 'tenant') {
      await run(current.account.id, () => mutations.deleteTenant.mutateAsync(current.account.id), `Conta "${current.account.name}" excluída.`);
    } else {
      setBusyId(current.row.id);
      try {
        const res = await mutations.deleteUser.mutateAsync(current.row.id);
        toast.success(res?.deletedTenants ? `Usuário excluído junto com ${res.deletedTenants} conta(s).` : 'Usuário excluído.');
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await logout.mutateAsync();
      navigate('/login');
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível encerrar a sessão.'));
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/60 backdrop-blur sticky top-0 z-20">
        <div className="container mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Crown className="h-5 w-5 text-primary-ink" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold leading-tight">Painel Master</h1>
                <Badge className="gap-1 border-primary/20 bg-primary/10 text-[10px] text-primary-ink">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Super Admin
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground leading-tight">
                Controle total de contas e dados da plataforma
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" asChild className="h-9 text-xs hidden sm:inline-flex">
              <Link to="/admin">
                <LayoutDashboard className="h-3.5 w-3.5 mr-1.5" />
                Meu painel
              </Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void handleLogout()}
              className="h-9 text-xs text-muted-foreground hover:text-destructive"
              title="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl px-4 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Visão geral da plataforma</h2>
            <p className="text-sm text-muted-foreground">
              Logado como {user?.email}. Aqui você vê e administra todas as contas.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/">
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Ver site
              </Link>
            </Button>
          </div>
        </div>

        {error && (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
                <Store className="h-3.5 w-3.5" /> Contas
              </div>
              <p className="text-2xl font-bold mt-1">{accounts.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
                <ShieldCheck className="h-3.5 w-3.5" /> Ativas
              </div>
              <p className="text-2xl font-bold mt-1 text-emerald-600">{stats.active}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
                <CalendarDays className="h-3.5 w-3.5" /> Em teste
              </div>
              <p className="text-2xl font-bold mt-1 text-amber-600">{stats.trial}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium">
                <CalendarDays className="h-3.5 w-3.5" /> Agendamentos
              </div>
              <p className="text-2xl font-bold mt-1">{stats.appointments}</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="contas" className="space-y-4">
          <TabsList>
            <TabsTrigger value="contas">Contas ({accounts.length})</TabsTrigger>
            <TabsTrigger value="usuarios">Usuários ({users.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="contas" className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                name="search-accounts"
                aria-label="Buscar contas por nome, slug ou e-mail do dono"
                autoComplete="off"
                spellCheck={false}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por conta, slug ou e-mail do dono…"
                className="pl-9"
              />
            </div>

            <Card>
              <CardHeader className="py-4">
                <CardTitle className="text-base">Contas cadastradas</CardTitle>
                <CardDescription>
                  Altere plano, status e teste; abra o painel da conta; transfira a propriedade ou exclua tudo.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : filteredAccounts.length === 0 ? (
                  <div className="py-14 text-center text-sm text-muted-foreground">
                    Nenhuma conta encontrada.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Conta</TableHead>
                        <TableHead>Plano</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Teste até</TableHead>
                        <TableHead className="text-right">Métricas</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAccounts.map((account) => (
                        <TableRow key={account.id}>
                          <TableCell className="align-top">
                            <div className="font-semibold leading-tight">{account.name}</div>
                            <div className="text-xs text-muted-foreground">/{account.slug}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {account.ownerEmail ?? 'sem dono'}
                            </div>
                          </TableCell>
                          <TableCell className="align-top">
                            <Select
                              value={account.plan}
                              onValueChange={(value) => handlePlanChange(account, value as NonNullable<MasterAccountRow['plan']>)}
                              disabled={busyId === account.id}
                            >
                              <SelectTrigger className="h-8 w-[120px] text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PLAN_OPTIONS.map((option) => (
                                  <SelectItem key={option.value} value={option.value} className="text-xs">
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="space-y-1">
                              {statusBadge(account.status)}
                              <Select
                                value={account.status}
                                onValueChange={(value) => handleStatusChange(account, value as NonNullable<MasterAccountRow['status']>)}
                                disabled={busyId === account.id}
                              >
                                <SelectTrigger className="h-8 w-[150px] text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {STATUS_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value} className="text-xs">
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="text-xs">{dateLabel(account.trialEndsAt)}</div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px] mt-1"
                              onClick={() => extendTrial(account, 7)}
                              disabled={busyId === account.id}
                            >
                              +7 dias
                            </Button>
                          </TableCell>
                          <TableCell className="align-top text-right text-xs text-muted-foreground whitespace-nowrap">
                            <div>{Number(account.appointmentsCount) || 0} agendamentos</div>
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs"
                                onClick={() => openPanel(account)}
                                disabled={busyId === account.id}
                              >
                                <LayoutDashboard className="h-3.5 w-3.5 mr-1" />
                                Painel
                              </Button>
                              <Button size="icon" variant="ghost" className="h-8 w-8" asChild title="Abrir página pública">
                                <a
                                  href={`/${account.slug}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`Abrir a página pública de ${account.name} em nova aba`}
                                >
                                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                </a>
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                title="Transferir propriedade"
                                aria-label={`Transferir a propriedade de ${account.name}`}
                                onClick={() => void transferOwner(account)}
                                disabled={busyId === account.id}
                              >
                                <UserCog className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                title="Excluir conta e todos os dados"
                                aria-label={`Excluir a conta ${account.name} e todos os dados`}
                                onClick={() => void deleteTenant(account)}
                                disabled={busyId === account.id}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="usuarios" className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                name="search-users"
                aria-label="Buscar usuários por nome ou e-mail"
                autoComplete="off"
                spellCheck={false}
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Buscar por nome ou e-mail…"
                className="pl-9"
              />
            </div>

            <Card>
              <CardHeader className="py-4">
                <CardTitle className="text-base">Usuários da plataforma</CardTitle>
                <CardDescription>
                  Conceda ou remova o acesso master e exclua usuários. Contas em que o usuário é o único dono são apagadas junto.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="py-14 text-center text-sm text-muted-foreground">
                    Nenhum usuário encontrado.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Usuário</TableHead>
                        <TableHead>Contas próprias</TableHead>
                        <TableHead>Cadastro</TableHead>
                        <TableHead>Último acesso</TableHead>
                        <TableHead className="text-right">Acesso</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUsers.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="font-semibold leading-tight flex items-center gap-2">
                              {row.name || row.email}
                              {isMasterRow(row) && (
                                <Badge className="gap-1 border-primary/20 bg-primary/10 text-[10px] text-primary-ink">
                                  <Crown className="h-3 w-3" /> master
                                </Badge>
                              )}
                              {row.id === user?.id && (
                                <Badge variant="outline" className="text-[10px]">você</Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">{row.email}</div>
                          </TableCell>
                          <TableCell className="text-sm">{Number(row.tenantsCount) || 0}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{dateLabel(row.createdAt)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{dateLabel(row.lastSignInAt)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant={isMasterRow(row) ? 'outline' : 'default'}
                                className="h-8 text-xs"
                                onClick={() => void toggleMaster(row)}
                                disabled={busyId === row.id || row.id === user?.id}
                              >
                                {isMasterRow(row) ? 'Remover master' : 'Tornar master'}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                title={isMasterRow(row)
                                  ? 'Remova o acesso master antes de excluir'
                                  : 'Excluir usuário definitivamente'}
                                onClick={() => void deleteUser(row)}
                                disabled={busyId === row.id || row.id === user?.id || isMasterRow(row)}
                              >
                                {busyId === row.id
                                  ? <Loader2 className="h-4 w-4 animate-spin" />
                                  : <Trash2 className="h-4 w-4" />}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
      <TypedConfirmDialog
        open={pending?.kind === 'owner'}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title="Transferir propriedade"
        description={pending?.kind === 'owner' ? `Novo proprietário de "${pending.account.name}" (e-mail já cadastrado).` : ''}
        inputLabel="E-mail do novo proprietário"
        confirmLabel="Transferir"
        onConfirm={confirmPending}
      />
      <TypedConfirmDialog
        open={pending?.kind === 'tenant'}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title="Excluir conta"
        description={pending?.kind === 'tenant' ? `Isso apaga "${pending.account.name}" e TODOS os dados (agendamentos, clientes, serviços).` : ''}
        expected={pending?.kind === 'tenant' ? pending.account.slug : undefined}
        confirmLabel="Excluir definitivamente"
        destructive
        onConfirm={confirmPending}
      />
      <TypedConfirmDialog
        open={pending?.kind === 'user'}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title="Excluir usuário"
        description={pending?.kind === 'user'
          ? `Excluir definitivamente ${pending.row.email}?${Number(pending.row.tenantsCount) > 0 ? ` Atenção: ${pending.row.tenantsCount} conta(s) da qual é o único dono também será(ão) apagada(s).` : ''}`
          : ''}
        expected={pending?.kind === 'user' ? pending.row.email : undefined}
        confirmLabel="Excluir definitivamente"
        destructive
        onConfirm={confirmPending}
      />
    </div>
  );
};

export default MasterDashboardPage;
