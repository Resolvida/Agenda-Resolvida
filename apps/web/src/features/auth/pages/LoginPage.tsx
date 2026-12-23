import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  MailCheck,
} from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Card, CardContent, CardHeader, CardDescription, CardTitle } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { brand } from '@/shared/config/brand';
import { errorMessage } from '@/shared/lib/errors';
import { useAuth } from '../hooks/useAuth';
import { toast } from 'sonner';

type Mode = 'login' | 'register' | 'recovery' | 'update-password';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, resendVerification, forgotPassword, resetPassword, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  // ?mode=register | ?mode=recovery (pede link) | ?mode=recovery&token=... (nova senha).
  // ?force=1 (botão "Entrar" da landing) exibe o login mesmo com sessão ativa.
  const searchParams = new URLSearchParams(location.search);
  const forceLogin = searchParams.get('force') === '1';
  const resetToken = searchParams.get('token');
  const initialMode: Mode = searchParams.get('mode') === 'register'
    ? 'register'
    : searchParams.get('mode') === 'recovery' ? (resetToken ? 'update-password' : 'recovery') : 'login';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  const locationState = location.state as { from?: string } | null;
  const destination = locationState?.from
    || (sessionStorage.getItem('onboarding_draft_v1') ? '/onboarding?complete=1' : '/admin');

  React.useEffect(() => {
    if (!forceLogin && !isAuthLoading && isAuthenticated && initialMode !== 'update-password') {
      navigate(destination, { replace: true });
    }
  }, [destination, forceLogin, initialMode, isAuthLoading, isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (mode === 'recovery') {
        await forgotPassword.mutateAsync(email);
        setRecoverySent(true);
        toast.success('Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.');
        return;
      }

      if (mode === 'update-password') {
        if (password !== confirmPassword) {
          toast.error('As senhas não coincidem.');
          return;
        }
        await resetPassword.mutateAsync({ token: resetToken ?? '', password });
        toast.success('Senha atualizada. Entre com a nova senha.');
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        navigate('/login', { replace: true });
        return;
      }

      if (mode === 'register') {
        if (!name.trim()) {
          toast.error('Informe seu nome completo.');
          return;
        }
        if (password !== confirmPassword) {
          toast.error('As senhas não coincidem.');
          return;
        }
        await register.mutateAsync({ email, password, name: name.trim() });
        // Preserva o destino (ex.: onboarding) até o clique no link do e-mail.
        sessionStorage.setItem('auth_next', destination);
        setPendingEmail(email.trim().toLowerCase());
        toast.success('Conta criada! Confirme seu e-mail para entrar.');
        return;
      }

      await login.mutateAsync({ email, password });
      toast.success('Bem-vindo(a) de volta!');
      navigate(destination, { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingEmail) return;
    setResendLoading(true);
    try {
      await resendVerification.mutateAsync(pendingEmail);
      toast.success('Reenviamos o link de confirmação. Confira sua caixa de entrada.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setResendLoading(false);
    }
  };

  if (pendingEmail) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-muted/25 px-4 py-10">
        <main className="mx-auto w-full max-w-md">
          <div className="mb-6">
            <Button variant="ghost" size="sm" asChild className="h-9 text-muted-foreground hover:text-foreground">
              <Link to="/">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Página inicial
              </Link>
            </Button>
          </div>

          <Card className="border-border/70 shadow-sm">
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <CardTitle className="font-display text-xl">Confirme seu e-mail</CardTitle>
              <CardDescription>
                Enviamos um link de confirmação para
                {' '}
                <strong className="text-foreground">{pendingEmail}</strong>.
                Abra o link para ativar sua conta.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-2">
              <Button
                type="button"
                className="h-11 w-full text-sm font-semibold"
                onClick={handleResendConfirmation}
                disabled={resendLoading}
              >
                {resendLoading ? 'Reenviando…' : 'Reenviar link de confirmação'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                onClick={() => { setPendingEmail(null); setMode('login'); }}
              >
                Já confirmei, quero entrar
              </Button>
              <p className="pt-1 text-center text-[11px] leading-relaxed text-muted-foreground">
                Não recebeu? Verifique a caixa de spam ou confira se o endereço está correto.
              </p>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-muted/25 px-4 py-10">
      <main className="mx-auto w-full max-w-md">
        {/* Back */}
        <div className="mb-6 flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild className="h-9 text-muted-foreground hover:text-foreground">
            <Link to="/">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Página inicial
            </Link>
          </Button>

          <Badge variant="outline" className="flex items-center gap-1 border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Área segura
          </Badge>
        </div>

        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card">
            <img src="/logo.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{brand.wordmark}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'login'
              ? 'Entre na sua conta para gerenciar sua agenda'
              : mode === 'register' ? 'Crie sua conta e comece a usar em minutos'
                : mode === 'recovery' ? 'Receba um link seguro para redefinir sua senha'
                  : 'Escolha uma nova senha para sua conta'}
          </p>
        </div>

        <Card className="border-border/70 shadow-sm">
          <CardHeader className="pb-2 text-center">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              {mode === 'login' ? 'Entrar na conta'
                : mode === 'register' ? 'Criar conta grátis'
                  : mode === 'recovery' ? 'Recuperar senha' : 'Definir nova senha'}
            </h2>
            <CardDescription>
              {mode === 'login'
                ? 'Acesse seu painel de administração'
                : mode === 'register' ? '5 dias grátis, sem cartão de crédito'
                  : mode === 'recovery' ? 'Enviaremos instruções para seu e-mail cadastrado'
                    : 'Sua nova senha deve ter pelo menos 8 caracteres'}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Name (register only) */}
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Seu nome completo</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="name"
                      type="text"
                      placeholder="Maria Silva"
                      className="pl-9"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Email */}
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="voce@exemplo.com"
                    className="pl-9"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              {mode !== 'recovery' && (
              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder={mode === 'register' || mode === 'update-password' ? 'Mínimo 8 caracteres' : '••••••••'}
                    className="pl-9 pr-9"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'register' || mode === 'update-password' ? 'new-password' : 'current-password'}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              )}

              {/* Confirm Password (register only) */}
              {(mode === 'register' || mode === 'update-password') && (
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirmar senha</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Repita a senha"
                      className="pl-9"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="h-11 w-full text-sm font-semibold" disabled={isLoading || (mode === 'recovery' && recoverySent)}>
                {isLoading
                  ? 'Aguarde…'
                  : mode === 'login' ? 'Entrar no painel'
                    : mode === 'register' ? 'Criar minha conta grátis'
                      : mode === 'recovery' ? recoverySent ? 'E-mail enviado' : 'Enviar link de recuperação'
                        : 'Salvar nova senha'}
              </Button>
            </form>

            {/* Toggle mode */}
            {mode === 'login' && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  className="text-xs text-primary-ink hover:underline"
                  onClick={() => { setMode('recovery'); setRecoverySent(false); }}
                >
                  Esqueci minha senha
                </button>
              </div>
            )}

            <div className="mt-5 text-center text-sm text-muted-foreground">
              {mode === 'login' ? (
                <>
                  Não tem conta?{' '}
                  <button
                    type="button"
                    className="text-primary-ink font-semibold hover:underline"
                    onClick={() => setMode('register')}
                  >
                    Criar conta grátis
                  </button>
                </>
              ) : mode === 'register' ? (
                <>
                  Já tem conta?{' '}
                  <button
                    type="button"
                    className="text-primary-ink font-semibold hover:underline"
                    onClick={() => setMode('login')}
                  >
                    Fazer login
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="text-primary-ink font-semibold hover:underline"
                  onClick={() => setMode('login')}
                >
                  Voltar para entrar
                </button>
              )}
            </div>

            {/* Security notice */}
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-border/60 bg-muted/30 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Sua conta é <strong>privada e segura</strong>. Apenas você tem acesso ao seu painel,
                agendamentos e faturamento. Nenhum dado seu é exibido para clientes.
              </p>
            </div>

            {/* Onboarding link */}
            {mode === 'login' && (
              <div className="mt-3 text-center">
                <Link
                  to="/onboarding"
                  className="flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-primary-ink"
                >
                  <Sparkles className="h-3 w-3" />
                  Cadastrar um novo estabelecimento
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default LoginPage;
