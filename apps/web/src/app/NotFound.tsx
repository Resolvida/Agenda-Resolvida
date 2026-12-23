import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/shared/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.warn(
      "404: rota inexistente:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/25 px-4">
      <div className="w-full max-w-md text-center">
        <p className="font-display text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
          Erro 404
        </p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-foreground">
          Página não encontrada
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
          O endereço que você tentou abrir não existe ou foi movido. Volte ao início para continuar.
        </p>
        <Button asChild className="mt-6 h-10 gap-2">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar ao início
          </Link>
        </Button>
      </div>
    </main>
  );
};

export default NotFound;
