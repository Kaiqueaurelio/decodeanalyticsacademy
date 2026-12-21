import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/hooks/useTheme';
import { AuthProvider } from '@/hooks/useAuth';
import { AudioPlayerProvider } from '@/contexts/AudioPlayerContext';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { useAuth } from '@/hooks/useAuth';
import { PageSkeleton } from '@/components/PageSkeleton';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AdPopup } from '@/components/AdPopup';
import { AdDraftPreviewOverlay } from '@/components/admin/AdDraftPreviewOverlay';
import { EllaSidebar } from '@/components/ella/EllaSidebar';
import { PersistentAdSpot } from '@/components/PersistentAdSpot';
import { StudentAppShell } from '@/components/dashboard/StudentAppShell';
import { AdminEnvironmentShell } from '@/components/admin/AdminEnvironmentShell';
import { useBMCWidget } from '@/hooks/useBMCWidget';

// Lazy load pages
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const ApostilaReaderPage = lazy(() => import('@/pages/ApostilaReaderPage'));
const ApostilaDoDiaPage = lazy(() => import('@/pages/ApostilaDoDiaPage'));
const SubjectPage = lazy(() => import('@/pages/SubjectPage'));
const NotebookPage = lazy(() => import('@/pages/NotebookPage'));
const SimuladoPage = lazy(() => import('@/pages/SimuladoPage'));
const ExercisesPage = lazy(() => import('@/pages/ExercisesPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const BibliotecaPage = lazy(() => import('@/pages/BibliotecaPage'));
const PlayBooksPage = lazy(() => import('@/pages/PlayBooksPage'));
const CoursesPage = lazy(() => import('@/pages/CoursesPage'));
const JobsPage = lazy(() => import('@/pages/JobsPage'));
const CareerHubPage = lazy(() => import('@/pages/CareerHubPage'));
const EmployabilityPage = lazy(() => import('@/pages/EmployabilityPage'));
const MaterialsPage = lazy(() => import('@/pages/MaterialsPage'));
const VideoPlayerPage = lazy(() => import('@/pages/VideoPlayerPage'));
const VideoLessonsPage = lazy(() => import('@/pages/VideoLessonsPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const AdminApostilaWorkbench = lazy(() => import('@/pages/AdminApostilaWorkbench'));
const AnunciePage = lazy(() => import('@/pages/AnunciePage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));
const TransparencyPage = lazy(() => import('@/pages/TransparencyPage'));
const OAuthConsentPage = lazy(() => import('@/pages/OAuthConsentPage'));
const OfflinePage = lazy(() => import('@/pages/OfflinePage'));
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { InstallAppButton } from '@/components/InstallAppButton';
import { PwaLiveManager } from '@/components/PwaLiveManager';
const SupportProjectPage = lazy(() => import('@/pages/SupportProjectPage'));
  const ExerciciosIndexPage = lazy(() => import('@/pages/ExerciciosIndexPage'));
const GabaritosPage = lazy(() => import('@/pages/GabaritosPage'));
const RevisaoPage = lazy(() => import('@/pages/RevisaoPage'));
const AdminAlunosPage = lazy(() => import('@/pages/AdminAlunosPage'));
const EventsPage = lazy(() => import('@/pages/EventsPage'));
  const CalculadoraPage = lazy(() => import('@/pages/CalculadoraPage'));
  const CommunityPage = lazy(() => import('@/pages/CommunityPage'));
  const EllaPage = lazy(() => import('@/pages/EllaPage'));
  const FlashcardsPage = lazy(() => import('@/pages/FlashcardsPage'));
  const NewsPage = lazy(() => import('@/pages/NewsPage'));
  const PerformancePage = lazy(() => import('@/pages/PerformancePage'));
  const PlanoEstudosPage = lazy(() => import('@/pages/PlanoEstudosPage'));
  const PreExamReviewPage = lazy(() => import('@/pages/PreExamReviewPage'));
  const ReviewPage = lazy(() => import('@/pages/ReviewPage'));
  const SchedulePage = lazy(() => import('@/pages/SchedulePage'));
  const TiraDuvidaPage = lazy(() => import('@/pages/TiraDuvidaPage'));
  const AdminBibliotecaPage = lazy(() => import('@/pages/AdminBibliotecaPage'));
  const AdminContentCenterPage = lazy(() => import('@/pages/AdminContentCenterPage'));
const AnnouncementDetailPage = lazy(() => import('@/pages/AnnouncementDetailPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * Ao trocar de página, volta ao topo. Com hash (#apostilas etc.), rola até a
 * seção — com algumas tentativas porque a página/seção pode montar via lazy.
 */
const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Início', '/exercicios': 'Exercícios', '/gabaritos': 'Gabaritos',
  '/simulado': 'Simulado', '/aulas-em-video': 'Aulas em vídeo', '/biblioteca': 'Biblioteca',
  '/comunidade': 'Comunidade', '/profile': 'Perfil', '/vagas': 'Vagas e estágios',
  '/plano-de-estudos': 'Plano de estudos', '/noticias': 'News Tech', '/eventos': 'Agenda',
  '/carreira': 'Central de Carreira', '/empregabilidade': 'Empregabilidade',
};
function routeTitle(pathname: string): string | undefined {
  if (pathname.startsWith('/reader/')) return 'apostila';
  if (pathname.startsWith('/video/')) return 'aula em vídeo';
  if (pathname.startsWith('/exercises/')) return 'exercício';
  return ROUTE_TITLES[pathname];
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const previousPathname = React.useRef(pathname);

  React.useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const timers = [0, 120, 350, 700].map((delay) =>
        window.setTimeout(() => {
          document.getElementById(id)?.scrollIntoView({ block: 'start' });
        }, delay),
      );
      previousPathname.current = pathname;
      return () => timers.forEach((timer) => window.clearTimeout(timer));
    }
    // Troca de página ou remoção do hash na mesma página (ex.: Início
    // a partir de #atividades): volta ao topo.
    window.scrollTo({ top: 0, left: 0 });
    previousPathname.current = pathname;
  }, [pathname, hash]);

  return null;
}

/**
 * Mantém links antigos funcionando sem voltar ao leitor legado, que não reúne
 * as páginas internas e já apresentou travamentos em produção. */
function LegacyApostilaRedirect() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  return <Navigate to={`/reader/${id || ''}${location.search}${location.hash}`} replace />;
}

function ReviewEnvironment() {
  const { isAdmin, roleChecked } = useAuth();
  if (!roleChecked) return <PageSkeleton title="Revisão de apostilas" />;
  return isAdmin ? (
    <AdminEnvironmentShell><RevisaoPage /></AdminEnvironmentShell>
  ) : (
    <StudentAppShell><RevisaoPage /></StudentAppShell>
  );
}

function useAdminCopyPatch() {
  const { user } = useAuth();
  React.useEffect(() => {
    const lastPatch = "v6.0.2";
    const patchNotes = "Security Hardening: Dependency upgrades and credential cleanup.";
    
    if (user && localStorage.getItem('last_patch') !== lastPatch) {
      console.log(`[AdminPatch] Applying ${lastPatch}: ${patchNotes}`);
      localStorage.setItem('last_patch', lastPatch);
    }
  }, [user]);
}

// Startup emergency patch: App is rendered immediately; recovery work is deferred to main.tsx.
const AppContent = () => {
  useAdminCopyPatch();
  useBMCWidget();
  const location = useLocation();


  return (
    <>
      <ScrollToTop />
      <OfflineIndicator />
      <InstallAppButton />
      <PwaLiveManager />
      <div className="opacity-100" aria-hidden={false}>
            <AdPopup />
            <AdDraftPreviewOverlay />
            <EllaSidebar />
            <PersistentAdSpot />
            <Suspense fallback={<PageSkeleton title={routeTitle(location.pathname)} />}>
              {/* key por rota: ao navegar, mostra o skeleton em vez de manter a tela anterior durante o lazy load */}
              <Routes location={location} key={location.pathname}>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
                <Route path="/anuncie" element={<AnunciePage />} />
                <Route path="/termos" element={<TermsPage />} />
                <Route path="/transparencia" element={<TransparencyPage />} />
                <Route path="/oauth/callback" element={<OAuthConsentPage />} />
                <Route path="/offline" element={<OfflinePage />} />
                <Route path="/apoio" element={<SupportProjectPage />} />

                {/* App Routes (Protected) */}
                <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                <Route path="/aviso/:id" element={<ProtectedRoute><AnnouncementDetailPage /></ProtectedRoute>} />
                <Route path="/apostila/:id" element={<ProtectedRoute><LegacyApostilaRedirect /></ProtectedRoute>} />
                <Route path="/apostilas/:id" element={<ProtectedRoute><LegacyApostilaRedirect /></ProtectedRoute>} />
                <Route path="/reader/:id" element={<ProtectedRoute><StudentAppShell><ApostilaReaderPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/aula-do-dia" element={<ProtectedRoute><StudentAppShell><ApostilaDoDiaPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/materia/:id" element={<ProtectedRoute><StudentAppShell><SubjectPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/caderno/:notebookId" element={<ProtectedRoute><StudentAppShell><NotebookPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/simulado/:id" element={<ProtectedRoute><StudentAppShell><SimuladoPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/exercises/:id" element={<ProtectedRoute><StudentAppShell><ExercisesPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/exercicios" element={<ProtectedRoute><StudentAppShell><ExerciciosIndexPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/revisao" element={<ProtectedRoute><ReviewEnvironment /></ProtectedRoute>} />
                <Route path="/gabaritos" element={<ProtectedRoute><StudentAppShell><GabaritosPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/eventos" element={<ProtectedRoute><StudentAppShell><EventsPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><StudentAppShell><ProfilePage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/biblioteca" element={<ProtectedRoute><StudentAppShell><BibliotecaPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/livros" element={<ProtectedRoute><StudentAppShell><PlayBooksPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/cursos" element={<ProtectedRoute><StudentAppShell><CoursesPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/vagas" element={<JobsPage />} />
                <Route path="/empregabilidade" element={<ProtectedRoute><StudentAppShell><EmployabilityPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/carreira" element={<ProtectedRoute><StudentAppShell><CareerHubPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/materiais" element={<ProtectedRoute><StudentAppShell><MaterialsPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/aulas-em-video" element={<ProtectedRoute><StudentAppShell><VideoLessonsPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/video/:id" element={<ProtectedRoute><StudentAppShell><VideoPlayerPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/calculadora" element={<ProtectedRoute><StudentAppShell><CalculadoraPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/comunidade" element={<ProtectedRoute><StudentAppShell><CommunityPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/ella" element={<ProtectedRoute><StudentAppShell><EllaPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/flashcards" element={<ProtectedRoute><StudentAppShell><FlashcardsPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/noticias" element={<ProtectedRoute><StudentAppShell><NewsPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/performance" element={<ProtectedRoute><StudentAppShell><PerformancePage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/plano-de-estudos" element={<ProtectedRoute><StudentAppShell><PlanoEstudosPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/revisao-prova/:eventId" element={<ProtectedRoute><StudentAppShell><PreExamReviewPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/review" element={<ProtectedRoute><StudentAppShell><ReviewPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/horarios" element={<ProtectedRoute><StudentAppShell><SchedulePage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/tira-duvida" element={<ProtectedRoute><StudentAppShell><TiraDuvidaPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/tira-duvidas" element={<Navigate to="/tira-duvida" replace />} />

                <Route path="/simulado" element={<ProtectedRoute><StudentAppShell><SimuladoPage /></StudentAppShell></ProtectedRoute>} />
                <Route path="/apoie" element={<Navigate to="/apoio" replace />} />
                <Route path="/apostilas" element={<Navigate to="/dashboard#apostilas" replace />} />
                <Route path="/community" element={<Navigate to="/comunidade" replace />} />
                <Route path="/jobs" element={<Navigate to="/vagas" replace />} />
                <Route path="/desempenho" element={<Navigate to="/performance" replace />} />
                <Route path="/materials" element={<Navigate to="/materiais" replace />} />
                <Route path="/messages" element={<Navigate to="/comunidade" replace />} />
                <Route path="/patrocine" element={<Navigate to="/anuncie" replace />} />
                <Route path="/perfil" element={<Navigate to="/profile" replace />} />
                <Route path="/terms" element={<Navigate to="/termos" replace />} />
                <Route path="/transparency" element={<Navigate to="/transparencia" replace />} />
                
                {/* Admin Routes (Protected) */}
                <Route path="/admin" element={<ProtectedRoute adminOnly><AdminEnvironmentShell><AdminPage /></AdminEnvironmentShell></ProtectedRoute>} />
                <Route path="/admin/apostilas/:id" element={<ProtectedRoute adminOnly><AdminEnvironmentShell><AdminApostilaWorkbench /></AdminEnvironmentShell></ProtectedRoute>} />
                <Route path="/admin/alunos" element={<ProtectedRoute adminOnly><AdminEnvironmentShell><AdminAlunosPage /></AdminEnvironmentShell></ProtectedRoute>} />
                <Route path="/admin/biblioteca" element={<ProtectedRoute adminOnly><AdminEnvironmentShell><AdminBibliotecaPage /></AdminEnvironmentShell></ProtectedRoute>} />
                <Route path="/admin/conteudo" element={<ProtectedRoute adminOnly><AdminEnvironmentShell><AdminContentCenterPage /></AdminEnvironmentShell></ProtectedRoute>} />
                <Route path="/admin/financeiro" element={<Navigate to="/admin?tab=overview" replace />} />
                <Route path="/admin/relatorios" element={<Navigate to="/admin?tab=overview" replace />} />

                {/* Fallback */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
      </div>
    </>
  );
};

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <AudioPlayerProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner position="bottom-right" visibleToasts={3} closeButton />
              <BrowserRouter>
                <AppContent />
              </BrowserRouter>
            </TooltipProvider>
          </AudioPlayerProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
