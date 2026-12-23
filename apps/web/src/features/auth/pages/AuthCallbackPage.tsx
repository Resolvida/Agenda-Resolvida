import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/shared/ui/card';
import { errorMessage } from '@/shared/lib/errors';
import { safeRedirectPath, useAuth } from '../hooks/useAuth';

/** Destino do link do e-mail de verificação: /auth/callback?token=...&type=verify */
export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { verifyEmail } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const token = params.get('token');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setError('Link inválido. Peça um novo e-mail de confirmação.');
      return;
    }
    verifyEmail.mutateAsync(token).then(
      () => {
        const next = safeRedirectPath(
          sessionStorage.getItem('auth_next')
            ?? (sessionStorage.getItem('onboarding_draft_v1') ? '/onboarding?complete=1' : null),
        );
        sessionStorage.removeItem('auth_next');
        navigate(next, { replace: true });
      },
      (err: unknown) => setError(errorMessage(err, 'Não foi possível confirmar seu e-mail.')),
    );
  }, [navigate, token, verifyEmail]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/25 px-4 py-10">
        <Card className="w-full max-w-md border-border/70 shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-full border border-destructive/20 bg-destructive/10 text-destructive">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Não foi possível confirmar</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild className="h-11 w-full">
              <Link to="/login">Voltar para o login</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div role="status" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-muted/25">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">Confirmando seu e-mail…</p>
    </div>
  );
};

export default AuthCallbackPage;
