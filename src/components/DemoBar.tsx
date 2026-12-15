import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Sparkles, 
  Scissors, 
  Dumbbell, 
  PlusCircle, 
  Home, 
  ChevronUp, 
  ChevronDown, 
  Zap,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSaas } from '@/contexts/SaasContext';
import { isDemoTenant } from '@/lib/demo';

/**
 * DemoBar — barra flutuante apenas para navegação entre as páginas PÚBLICAS de demo.
 * Não exibe botão de acesso ao painel admin (área privada do proprietário).
 */
export const DemoBar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { tenants, setCurrentTenant } = useSaas();
  const [isExpanded, setIsExpanded] = useState(true);
  const [isDismissed, setIsDismissed] = useState(false);
  const searchParams = new URLSearchParams(location.search);
  const isEmbedded = searchParams.has('embed');

  const isDemoBooking = tenants.some(
    (tenant) =>
      isDemoTenant(tenant) &&
      (location.pathname === `/${tenant.slug}` ||
        location.pathname === `/agendar/${tenant.slug}`),
  );
  if (!isDemoBooking) return null;
  if (isDismissed) return null;
  if (isEmbedded) return null;

  const goToTenant = (slug: string) => {
    const found = tenants.find((t) => t.slug === slug);
    if (found) {
      setCurrentTenant(found);
    }
    navigate(`/${slug}`);
  };

  return (
    <div className="fixed bottom-3 right-3 z-50 sm:right-6">
      <div className="max-w-sm rounded-xl border border-border/70 bg-card/95 p-2.5 text-foreground shadow-lg backdrop-blur-md sm:max-w-md">
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-1.5">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="flex items-center gap-1 text-xs font-semibold tracking-tight">
              <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
              Demo — explore os nichos
            </span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
              onClick={() => setIsExpanded(!isExpanded)}
              aria-label={isExpanded ? 'Recolher demonstração' : 'Expandir demonstração'}
              aria-expanded={isExpanded}
            >
              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
              onClick={() => setIsDismissed(true)}
              title="Fechar"
              aria-label="Fechar demonstração"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {isExpanded && (
          <div className="mt-2 space-y-2 border-t border-border/50 pt-2">
            <p className="px-1 text-[10px] leading-tight text-muted-foreground">
              Veja como clientes fazem o agendamento em cada tipo de negócio:
            </p>

            <div className="grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-3">
              <Button
                size="sm"
                variant={location.pathname === '/laryssa-nails' ? 'default' : 'outline'}
                className="h-8 text-[11px] px-2 font-medium"
                onClick={() => goToTenant('laryssa-nails')}
              >
                <Sparkles className="h-3 w-3 mr-1 text-pink-500" />
                Manicure
              </Button>

              <Button
                size="sm"
                variant={location.pathname === '/barbearia-vintage' ? 'default' : 'outline'}
                className="h-8 text-[11px] px-2 font-medium"
                onClick={() => goToTenant('barbearia-vintage')}
              >
                <Scissors className="h-3 w-3 mr-1 text-amber-500" />
                Barbearia
              </Button>

              <Button
                size="sm"
                variant={location.pathname === '/salao-lumiere' ? 'default' : 'outline'}
                className="h-8 text-[11px] px-2 font-medium"
                onClick={() => goToTenant('salao-lumiere')}
              >
                <Sparkles className="h-3 w-3 mr-1 text-rose-400" />
                Sal?o
              </Button>

              <Button
                size="sm"
                variant={location.pathname === '/pet-care' ? 'default' : 'outline'}
                className="h-8 text-[11px] px-2 font-medium"
                onClick={() => goToTenant('pet-care')}
              >
                <Sparkles className="h-3 w-3 mr-1 text-emerald-500" />
                Pet Shop
              </Button>

              <Button
                size="sm"
                variant={location.pathname === '/iron-gym' ? 'default' : 'outline'}
                className="h-8 text-[11px] px-2 font-medium"
                onClick={() => goToTenant('iron-gym')}
              >
                <Dumbbell className="mr-1 h-3 w-3 text-blue-500" aria-hidden="true" />
                Academia
              </Button>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <Button
                size="sm"
                variant={location.pathname === '/onboarding' ? 'secondary' : 'ghost'}
                className="flex-1 h-7 text-[11px]"
                onClick={() => navigate('/onboarding')}
              >
                <PlusCircle className="mr-1 h-3 w-3 text-emerald-500" aria-hidden="true" />
                Criar meu negócio
              </Button>

              <Button
                size="sm"
                variant={location.pathname === '/' ? 'secondary' : 'ghost'}
                className="h-7 px-2 text-[11px]"
                onClick={() => navigate('/')}
                aria-label="Ir para a página inicial"
              >
                <Home className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default DemoBar;
