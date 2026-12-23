import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AdminGuard, MasterGuard, ProtectedRoute } from './guards';
import NotFound from './NotFound';
import { DemoBar } from '@/features/demo/components/DemoBar';

// Cada tela vira um chunk próprio: visitante da landing não baixa painel/master/onboarding.
const LandingPage = lazy(() => import('@/features/landing/pages/LandingPage'));
const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage'));
const AuthCallbackPage = lazy(() => import('@/features/auth/pages/AuthCallbackPage'));
const OnboardingPage = lazy(() => import('@/features/onboarding/pages/OnboardingPage'));
const PlansPage = lazy(() => import('@/features/billing/pages/PlansPage'));
const AdminDashboardPage = lazy(() => import('@/features/admin/pages/AdminDashboardPage'));
const MasterDashboardPage = lazy(() => import('@/features/master/pages/MasterDashboardPage'));
const DemoAdminPage = lazy(() => import('@/features/demo/pages/DemoAdminPage'));
const PublicBookingPage = lazy(() => import('@/features/public-booking/pages/PublicBookingPage'));

const PageLoader = () => (
  <div role="status" className="flex min-h-screen items-center justify-center bg-muted/25">
    <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    <span className="sr-only">Carregando…</span>
  </div>
);

export function AppRoutes() {
  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          {/* Rotas fixas vêm antes de /:slug (o roteador prioriza segmentos estáticos). */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/planos" element={<ProtectedRoute><PlansPage /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminGuard><AdminDashboardPage /></AdminGuard>} />
          <Route path="/master" element={<MasterGuard><MasterDashboardPage /></MasterGuard>} />
          <Route path="/demo/admin/:slug" element={<DemoAdminPage />} />

          {/* Páginas públicas de agendamento (a API recusa slugs reservados e o prefixo demo-). */}
          <Route path="/agendar/:slug" element={<PublicBookingPage />} />
          <Route path="/:slug" element={<PublicBookingPage />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <DemoBar />
    </>
  );
}
