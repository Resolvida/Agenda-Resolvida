import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { Toaster } from '@/shared/ui/sonner';
import { ApiError, onSessionLost, registerDemoRouter, setAccessToken } from '@/shared/lib/http';
import { ME_KEY } from '@/features/auth/hooks/useAuth';
import { isDemoPath } from '@/features/demo/demo';

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Erros 4xx (negócio/validação) não se resolvem repetindo a chamada.
        retry: (count, error) => !(error instanceof ApiError && error.status > 0 && error.status < 500) && count < 2,
      },
    },
  });

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => {
    const client = createQueryClient();
    // Refresh falhou: a sessão acabou; os guards redirecionam para o login.
    onSessionLost(() => {
      setAccessToken(null);
      client.setQueryData(ME_KEY, null);
    });
    // Modo demo: o adapter (mock-data) só é baixado quando uma rota demo é chamada.
    registerDemoRouter({
      match: isDemoPath,
      handle: async (req) => (await import('@/features/demo/adapter')).demoRouter.handle(req),
    });
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        {children}
      </TooltipProvider>
    </QueryClientProvider>
  );
}
