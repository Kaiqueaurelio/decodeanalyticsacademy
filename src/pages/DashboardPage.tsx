import { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";

import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useGamification } from '@/hooks/useGamification';
import { useExamFocus } from '@/hooks/useExamFocus';
import { StudentSidebar } from '@/components/dashboard/StudentSidebar';
import { DashboardTopbar } from '@/components/dashboard/DashboardTopbar';
import BuyMeCoffeeButton from '@/components/BuyMeCoffeeButton';
import { HallOfFame } from '@/components/HallOfFame';
import { HeroGreetingCard } from '@/components/dashboard/HeroGreetingCard';
import { AnnouncementsBoard } from '@/components/AnnouncementsBoard';
import { ActivitiesToDoSection, RecommendedExercisesSection } from '@/components/dashboard/DashboardSections';
import { ProgressSummaryRow } from '@/components/dashboard/DashboardCarousels';
import { SubjectFolderGrid } from '@/components/dashboard/SubjectFolderGrid';
import { SemesterFilter } from '@/components/dashboard/filters/SemesterFilter';
import { AdBanner } from '@/components/AdBanner';
import { AdSidebar } from '@/components/AdSidebar';
import { Watermark } from '@/components/Watermark';
import { Reveal } from '@/components/Reveal';
import { OverallProgressCard } from '@/components/OverallProgressCard';
import { StudyGoalsConfig } from '@/components/gamification/StudyGoalsConfig';


import { ExamCalendarWidget } from '@/components/ExamCalendarWidget';
import { StartHereCard } from '@/components/dashboard/StartHereCard';
import { WeeklyChallengeCard } from '@/components/dashboard/WeeklyChallengeCard';
import { RitmoEstudoCard } from '@/components/dashboard/RitmoEstudoCard';
import { LigaSemanaCard } from '@/components/dashboard/LigaSemanaCard';
import { DesafioJaneiroCard } from '@/components/dashboard/DesafioJaneiroCard';
import { TestimonialInviteCard } from '@/components/dashboard/TestimonialInviteCard';
import { MapaJornadaCard } from '@/components/dashboard/MapaJornadaCard';
import { certificateEligible } from '@/lib/study-increments';
import { ExamPlanCard, MilestonesCard } from '@/components/dashboard/FreeFeaturesCards';
import { Leaderboard } from '@/components/Leaderboard';
import { CertificatesCard } from '@/components/dashboard/CertificatesCard';
import { TermsFooterLink } from '@/components/TermsFooterLink';
import { ContinueWhereLeftCard } from '@/components/ContinueWhereLeftCard';
import { StudyHeatmap } from '@/components/gamification/StudyHeatmap';
import { useApostilasList, useExerciseCounts, useDashboardStats, type ApostilaSummary } from '@/hooks/queries/useDashboardData';
import { useUserProfile } from '@/hooks/queries/useUserProfile';
import { useApostilaProgressMap } from '@/hooks/useApostilaProgressMap';
import { BY_SEMESTER, canonicalSubjectKey } from '@/lib/subject-semester-map';
import { accuracyPercent } from '@/lib/student-stats';
import { fixKnownAccents } from '@/lib/content-formatting';
import { CANONICAL_GROUPS, groupByCanonical, type CanonicalGroup } from '@/lib/subjectGroups';
import { BookOpen, Search, X, Clock, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { NewUpdatePopup } from '@/components/NewUpdatePopup';
import { McpSyncButton } from '@/components/dashboard/McpSyncButton';
import { FeaturedJobsWidget } from '@/components/dashboard/FeaturedJobsWidget';
import { preloadApostilaReaderWhenIdle } from '@/lib/preload-reader';



const EMPTY_FIXED_APOSTILAS: Record<string, string> = {};

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const dashboardSearch = searchParams.get('search') || '';
  const prefersReducedMotion = useReducedMotion();
  const gamification = useGamification();
  const examFocus = useExamFocus();
  const { data: profile, isLoading: loadingProfile } = useUserProfile(user?.id);
  const { progressMap: readingProgress, loading: loadingReadingProgress } = useApostilaProgressMap();
  const [selectedSemester, setSelectedSemester] = useState<number | null>(() => {
    const saved = localStorage.getItem('selectedSemestre');
    if (saved) return parseInt(saved, 10);
    return null; 
  });
  const [sortOrder, setSortOrder] = useState<'category' | 'date'>('category');

  // Âncoras do Dashboard (#minhas-disciplinas, #apostilas): rolar até
  // a seção mesmo quando o aluno já está no Dashboard — sem isso,
  // "Abrir uma apostila" do Comece por aqui não fazia nada visível.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [location.hash]);

  // Leitor pré-carregado no idle: clicar numa apostila troca de tela
  // na hora, sem a URL mudar e a tela ficar no Dashboard.
  useEffect(() => { preloadApostilaReaderWhenIdle(); }, []);

  // Acesso definido pelo admin (semestres + matérias). Vazio = sem restrição.
  const { data: studentAccess } = useQuery({
    queryKey: ['student-access', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase.from('student_access').select('semesters, subjects').eq('user_id', user!.id).maybeSingle();
      return (data as { semesters: number[]; subjects: string[] } | null) ?? null;
    },
    staleTime: 60_000,
  });
  const assignedSemesters = studentAccess?.semesters ?? [];
  const assignedSubjectKeys = useMemo(() => new Set((studentAccess?.subjects ?? []).map((s) => canonicalSubjectKey(s))), [studentAccess]);

  useEffect(() => {
    if (!assignedSemesters.length) return;
    if (selectedSemester === null || !assignedSemesters.includes(selectedSemester)) {
      setSelectedSemester(assignedSemesters[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentAccess]);

  // Sincroniza o semestre inicial com o perfil do aluno
  useEffect(() => {
    if (selectedSemester === null && !localStorage.getItem('selectedSemestre')) {
      // Se não houver preferência salva nem semestre no perfil, não filtramos por padrão para mostrar tudo
      setSelectedSemester(null); 
    }
  }, [profile?.semester, selectedSemester]);

  const { data: apostilasRaw = [], isLoading: loadingApostilas, isError: errorApostilas } = useApostilasList({ semester: selectedSemester });
  
  useEffect(() => {
    if (errorApostilas) {
      console.error("[DashboardPage] Erro ao carregar apostilas");
      toast.error("Erro ao carregar materiais. Tente recarregar a página.");
    }
  }, [errorApostilas]);

  const { data: fixedApostilasData, isLoading: loadingFixedApostilas } = useQuery({
    queryKey: ['fixed-apostilas'],
    queryFn: async () => {
      const { data, error } = await supabase.from('fixed_apostilas').select('semester, subject_key, apostila_id');
      if (error) throw error;
      const map: Record<string, string> = {};
      data.forEach(f => {
        map[`${f.semester}-${f.subject_key}`] = f.apostila_id;
      });
      return map;
    },
    staleTime: 1000 * 60 * 5 // 5 min
  });
  const fixedApostilas = fixedApostilasData ?? EMPTY_FIXED_APOSTILAS;
  const { data: exerciseCounts = {}, isLoading: loadingExerciseCounts } = useExerciseCounts();
  const { data: statsData, isLoading: loadingStats } = useDashboardStats(user?.id);
  const stats = statsData || { total: 0, hits: 0, errors: 0, byApostila: {} };
  const loading = loadingApostilas || loadingStats || loadingFixedApostilas || loadingExerciseCounts;
  const [query, setQuery] = useState(dashboardSearch);

  useEffect(() => {
    setQuery(dashboardSearch);
    if (dashboardSearch) {
      requestAnimationFrame(() => {
        document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [dashboardSearch]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('decode_sidebar_collapsed') === 'true');

  useEffect(() => {
    localStorage.setItem('decode_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  // Lógica de processamento de apostilas (filtro + placeholders de semestres futuros)
  const apostilas = useMemo(() => {
    // 1. Filtragem por semestre se selecionado
    // Bônus e Canivete Suíço são transversais e devem aparecer em todos os semestres.
    const list = selectedSemester
      ? apostilasRaw.filter(a => {
          const sKey = canonicalSubjectKey(a.category);
          const isFixedForThisSemester = fixedApostilas[`${selectedSemester}-${sKey}`] === a.id;
          
          return (
            a.semester === selectedSemester || 
            a.semester === 0 || 
            a.category === 'Bônus' || 
            a.category === 'Canivete Suíço do Estudante' || 
            a.category?.toLowerCase().includes('bonus') ||
            a.category?.toLowerCase().includes('canivete') ||
            isFixedForThisSemester
          ) && a.published;
        })
      : apostilasRaw.filter(a => a.published);
    const isCross = (c?: string | null) => !!c && (c === 'Bônus' || /bonus|b\u00f4nus|canivete/i.test(c));
    if (assignedSubjectKeys.size) {
      const kept = list.filter(a => isCross(a.category) || assignedSubjectKeys.has(canonicalSubjectKey(a.category)));
      list.length = 0; list.push(...kept);
    }

    const sortByPreference = (items: ApostilaSummary[]) => {
      if (sortOrder !== 'date') return items;
      return [...items].sort((a, b) => {
        const aTime = new Date(a.saved_date || a.updated_at || a.created_at).getTime();
        const bTime = new Date(b.saved_date || b.updated_at || b.created_at).getTime();
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0) || String(a.category || '').localeCompare(String(b.category || ''));
      });
    };

    // 2. Placeholder para disciplinas da grade (1º ao 8º)
    const showAcademicPlaceholders = true;
    if (selectedSemester && showAcademicPlaceholders) {
      const canonicalSubjects = BY_SEMESTER[selectedSemester] || [];
      const teacherMap: Record<string, string> = {
        'Logica de Programacao': 'Prof. Dr. Ricardo Silva',
        'Matematica Discreta': 'Profa. Ana Paula',
        'Introducao a Computacao': 'Prof. Anderson Lima',
        'Comunicacao e Expressao': 'Profa. Mariana Costa',
        'Fundamentos de Sistemas de Informacao': 'Prof. Jorge Amaral',
        'Orientada a Objeto (POO)': 'Prof. Luiz Henrique',
        'Calculo Diferencial e Integral I': 'Prof. Valter Braga',
        'Algebra Linear': 'Prof. Fabio Souza',
        'Arquitetura e Organizacao de Computadores': 'Prof. Roberto Santos',
        'Estrutura de Dados': 'Prof. Anderson Lima',
        'Banco de Dados': 'Prof. Carlos Oliveira',
        'Engenharia de Software': 'Profa. Ana Paula',
        'Programacao Web': 'Prof. Sergio Murilo',
        'Analise e Projeto de Sistemas': 'Prof. Andre Luiz',
        'Sistemas Operacionais e Mobile': 'Prof. Anderson Lima',
        'Calculo Numerico Computacional': 'Prof. Jorge Amaral',
        'Pesquisa Operacional': 'Prof. Dr. Ricardo Silva',
        'Aspectos Teoricos da Computacao': 'Profa. Ana Paula',
        'Processamento de Imagem e Visao Computacional': 'Prof. Luiz Henrique',
        'Ciencia de Dados': 'Profa. Mariana Costa',
        'Metodos de Pesquisa': 'Profa. Clarisse Lispector',
        'Interdisciplinar de Ciencia da Computacao': 'Coordenacao CC',
        'Engenharia de Software II': 'Profa. Ana Paula',
        'Mineracao de Dados': 'Profa. Mariana Costa',
        'Analise de Algoritmos': 'Prof. Luiz Henrique',
        'Seguranca da Informacao': 'Prof. Carlos Oliveira',
        'Computacao em Nuvem': 'Prof. Roberto Santos',
        'Aprendizado de Maquina (Machine Learning)': 'Prof. Fabiano Gomes',
        'Topicos Especiais de Computacao': 'Prof. Sergio Murilo',
        'Sistemas Digitais': 'Prof. Fabio Souza',
        'Trabalho de Conclusao de Curso (TCC)': 'Coordenacao CC',
        'Empreendedorismo': 'Prof. Marcos Viana',
        'Gestao de Projetos': 'Prof. Andre Luiz',
        'Etica Profissional': 'Profa. Clarisse Lispector',
        'Computacao de Alto Desempenho': 'Prof. Valter Braga',
      };

      // Criar lista de disciplinas (materias) que já existem no banco para este semestre
      const existingCategoriesKeys = new Set(list.map(a => canonicalSubjectKey(a.category)));

      // Gerar placeholders apenas para as disciplinas da grade que NÃO possuem nenhum conteúdo vinculado
      const placeholders: ApostilaSummary[] = canonicalSubjects
        .filter(subject => !existingCategoriesKeys.has(canonicalSubjectKey(subject)))
        .filter(subject => !assignedSubjectKeys.size || assignedSubjectKeys.has(canonicalSubjectKey(subject)))
        .map((subject, idx) => ({
          id: `placeholder-${selectedSemester}-${idx}`,
          title: `Caderno de ${fixKnownAccents(subject)}`,
          category: fixKnownAccents(subject),
          semester: selectedSemester,
          isPlaceholder: true,
          published: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          cover_url: null,
          file_url: null,
          source_type: null,
          course: null,
          teacher: teacherMap[subject] || 'Professor da Disciplina',
          saved_date: null,
        }));

      return sortByPreference([...list, ...placeholders]);
    }

    return sortByPreference(list);
  }, [apostilasRaw, selectedSemester, fixedApostilas, sortOrder, assignedSubjectKeys]);
  
  

  useEffect(() => {
    if (selectedSemester !== null) {
      localStorage.setItem('selectedSemestre', selectedSemester.toString());
    } else {
      localStorage.removeItem('selectedSemestre');
    }
  }, [selectedSemester]);

  useEffect(() => {
    if (!user) return;
    
    // O progresso acadêmico é calculado a partir das atividades reais do aluno.
    // Não marque semestres automaticamente: isso distorce os indicadores de estudo.


    gamification.updateStreak();
    gamification.checkAndAwardBadge('first_login');

  }, [user, profile?.full_name]);

  const handlePomodoroComplete = async () => {
    if (!user) return;
    await supabase.from('pomodoro_sessions').insert({ user_id: user.id, duration: 25, completed: true });
    gamification.addXP(15);
  };

  const totalExercises = Object.values(exerciseCounts).reduce((sum, count) => sum + count, 0);
  const answeredExercises = stats.hits + stats.errors;
  const overallProgress = totalExercises > 0 ? Math.min(100, Math.round((answeredExercises / totalExercises) * 100)) : 0;
  const heatmapData = stats.byApostila ? Object.entries(stats.byApostila).map(([_, summary]) => {
    const itemStats = summary as { hits?: number; errors?: number };
    return {
      date: new Date().toISOString().split('T')[0], // Fallback para data atual se não houver timestamp no stats
      count: (itemStats.hits || 0) + (itemStats.errors || 0),
    };
  }) : [];
  
  const disciplinesTotal = new Set(apostilas.map((a) => a.category || 'Geral')).size;
  const apostilasIniciadas = Object.values(readingProgress).filter((item) => item.status !== 'nao-iniciada').length;
  const apostilasConcluidas = Object.values(readingProgress).filter((item) => item.status === 'concluida').length;
  // Disciplinas fechadas de verdade (todas as apostilas concluídas),
  // para a comemoração de marco da Ella companheira.
  const completedDisciplines = useMemo(() => {
    const byCategory = new Map<string, string[]>();
    for (const apostila of apostilas) {
      if (apostila.id.startsWith('placeholder-')) continue;
      const category = apostila.category?.trim() || 'Geral';
      byCategory.set(category, [...(byCategory.get(category) || []), apostila.id]);
    }
    return [...byCategory.entries()]
      .filter(([, ids]) => certificateEligible(ids.map((id) => readingProgress[id]?.status)))
      .map(([category]) => category);
  }, [apostilas, readingProgress]);
  const overallAccuracy = accuracyPercent(stats.hits, answeredExercises);

  const groupedApostilas = useMemo(() => groupByCanonical(apostilas), [apostilas]);
  const groupProgress = useMemo(() => {
    const progress = {} as Record<CanonicalGroup, number>;

    CANONICAL_GROUPS.forEach((group) => {
      const groupItems = groupedApostilas[group];
      const answered = groupItems.reduce((sum, apostila) => {
        const itemStats = stats.byApostila[apostila.id];
        return sum + (itemStats?.hits || 0) + (itemStats?.errors || 0);
      }, 0);
      const total = groupItems.reduce((sum, apostila) => sum + (exerciseCounts[apostila.id] || 0), 0);
      progress[group] = total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0;
    });

    return progress;
  }, [exerciseCounts, groupedApostilas, stats.byApostila]);

  const groupCounts = useMemo(() => {
    const counts = {} as Record<CanonicalGroup, number>;
    CANONICAL_GROUPS.forEach((group) => {
      counts[group] = groupedApostilas[group].length;
    });
    return counts;
  }, [groupedApostilas]);

  return (
    <div className="min-h-dvh bg-background relative selection:bg-primary/20 overflow-x-hidden">
      <Watermark />
      <NewUpdatePopup />

      <StudentSidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <div className={`flex min-h-dvh flex-col transition-[padding] duration-300 ease-out ${sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[264px]'}`}>
        <DashboardTopbar hideSearchOnMobile={false} />

        <motion.main
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? undefined : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[1440px] flex-1 animate-content-show space-y-6 px-4 pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 lg:px-8 lg:py-8"
        >
          {profile && !profile.full_name?.trim() && (
            <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Complete seu perfil</p>
                <p className="text-sm text-muted-foreground">
                  Adicione seu nome para personalizar sua experiência. Essa etapa é opcional.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => navigate('/profile')}>
                Abrir perfil
              </Button>
            </div>
          )}

          <StartHereCard
            apostilasIniciadas={apostilasIniciadas}
            answeredExercises={answeredExercises}
            apostilas={apostilasRaw.filter((a) => a.published)}
            readingProgress={readingProgress}
            profileSemester={profile?.semester ?? null}
          />

          {/* Dashboard por prioridade: hoje → caminho → conquistas.
              Nenhum card foi removido; só agrupado com hierarquia. */}
          <section aria-label="Hoje" className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Hoje</h2>
              <p className="text-sm text-muted-foreground">Continue de onde parou e acompanhe sua semana.</p>
            </div>
            <Reveal from="bottom" delay={10}>
              <HeroGreetingCard
                name={profile?.full_name || ''}
                overallProgress={overallProgress}
                totalApostilas={Array.isArray(apostilas) ? apostilas.length : 0}
                totalAnswered={answeredExercises}
                loading={loading || loadingProfile}
                level={gamification.xp.level}
                completedDisciplines={completedDisciplines}
              />
            </Reveal>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <ContinueWhereLeftCard />
                <div className="flex justify-end">
                  <McpSyncButton />
                </div>
              </div>
              <LigaSemanaCard />
            </div>
            <DesafioJaneiroCard />
          </section>

          <section aria-label="Seu caminho de estudos" className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Seu caminho de estudos</h2>
              <p className="text-sm text-muted-foreground">Ritmo, mapa da disciplina e o desafio da semana.</p>
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <RitmoEstudoCard apostilas={apostilas} readingProgress={readingProgress} />
              <WeeklyChallengeCard />
            </div>
            <MapaJornadaCard apostilas={apostilas} readingProgress={readingProgress} />
          </section>

          <section aria-label="Conquistas, plano e ranking" className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Conquistas, plano e ranking</h2>
              <p className="text-sm text-muted-foreground">O que você já conquistou e o plano até a prova.</p>
            </div>
            <MilestonesCard answered={answeredExercises} completed={apostilasConcluidas} started={apostilasIniciadas} />
            <TestimonialInviteCard
              completedApostilas={apostilasConcluidas}
              answeredExercises={answeredExercises}
              level={gamification.xp.level}
            />
            <CertificatesCard studentName={profile?.full_name} apostilas={apostilas} readingProgress={readingProgress} />
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <ExamPlanCard total={apostilas.length} completed={apostilasConcluidas} />
              <Leaderboard />
            </div>
          </section>

          {/* Dashboard Summary Bar */}
          <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-border/10 overflow-x-auto scrollbar-none">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <BookOpen className="h-4 w-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-bold text-muted-foreground/60 leading-none">Disciplinas</span>
                <span className="text-xs font-bold">{loading ? 'Carregando…' : `${disciplinesTotal} Ativas`}</span>
              </div>
            </div>

            <div className="h-4 w-px bg-border/40" />

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSortOrder(sortOrder === 'category' ? 'date' : 'category')}
                className="h-8 px-2 text-[10px] font-black uppercase tracking-widest gap-2 hover:bg-primary/10 hover:text-primary"
              >
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground/60">Ordem:</span>
                  <span>{sortOrder === 'category' ? 'Matéria' : 'Data'}</span>
                </div>
                {sortOrder === 'category' ? <BookOpen className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/aula-do-dia${selectedSemester ? `?semester=${selectedSemester}` : ''}`)}
                className="h-8 px-3 text-[10px] font-black uppercase tracking-widest gap-2 bg-purple-500/10 border-purple-500/20 text-purple-400 hover:bg-purple-500/20"
              >
                <Sparkles className="h-3 w-3" />
                Aula do Dia
              </Button>
            </div>

            <div className="ml-auto flex items-center gap-3">
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-[10px] font-bold text-primary uppercase leading-none">Progresso Geral</span>
                <span className="text-xs font-black">{loading ? '…' : `${overallProgress}%`}</span>
              </div>
              <div className="h-1.5 w-24 bg-muted rounded-full overflow-hidden hidden sm:block">
                <div 
                  className="h-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.5)] transition-all duration-1000" 
                  style={{ width: `${overallProgress}%` }} 
                />
              </div>
            </div>
          </div>

          <Reveal from="bottom" delay={15}>
            <OverallProgressCard
              overallProgress={overallProgress}
              overallAccuracy={overallAccuracy}
              groupProgress={groupProgress}
              groupCounts={groupCounts}
              totalApostilas={Array.isArray(apostilas) ? apostilas.length : 0}
              loading={loading}
            />
          </Reveal>

          <Reveal from="bottom" delay={18}>
            <AnnouncementsBoard />
          </Reveal>

          {/* Uma única instância de publicidade no dashboard (ao lado do apoio). */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <AdBanner position="inline" />
            </div>
            <div className="flex shrink-0 items-center justify-center sm:justify-end">
              <BuyMeCoffeeButton
                variant="minimal"
                size="small"
                text="Apoiar o projeto"
                className="w-full sm:w-auto"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 space-y-5">
              <Reveal from="bottom" delay={25}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <StudyHeatmap data={heatmapData} />
                </div>
              </Reveal>

              <div id="atividades" className="scroll-mt-24">
                <Reveal from="bottom" delay={30}>
                  <ActivitiesToDoSection
                    apostilas={Array.isArray(apostilas) ? apostilas : []}
                    exerciseCounts={exerciseCounts || {}}
                    examFocusSubject={examFocus?.subject || null}
                  />
                </Reveal>
              </div>

              <Reveal from="bottom" delay={35}>
                <RecommendedExercisesSection 
                  apostilas={Array.isArray(apostilas) ? apostilas : []} 
                  exerciseCounts={exerciseCounts || {}} 
                />
              </Reveal>
            </div>

            <div className="lg:col-span-4 space-y-5">
              <Reveal from="bottom" delay={25}>
                <div className="space-y-5">
                  <HallOfFame />
                  <div className="rounded-2xl border border-border bg-card p-5">
                    <header className="flex items-center justify-between mb-3">
                      <h3 className="font-bold text-base">Agenda · Próximos prazos</h3>
                    </header>
                    <ExamCalendarWidget />
                  </div>
                  <FeaturedJobsWidget />
                </div>
              </Reveal>
              
              <Reveal from="bottom" delay={45}>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <header className="flex items-center gap-2 mb-4">
                    <div className="h-8 w-8 rounded-lg bg-accent/20 text-accent flex items-center justify-center">
                      <Search className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm">Busca Rápida</h3>
                      <p className="text-[10px] text-muted-foreground">Filtre suas disciplinas e apostilas</p>
                    </div>
                  </header>
                  <form
                    className="relative"
                    role="search"
                    onSubmit={(e) => {
                      e.preventDefault();
                      document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    <label htmlFor="dashboard-quick-search" className="sr-only">
                      Busca rápida de disciplina ou apostila
                    </label>
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="dashboard-quick-search"
                      name="dashboard-quick-search"
                      type="search"
                      autoComplete="off"
                      value={query}
                      onChange={(e) => setQuery(e.target.value.slice(0, 80))}
                      placeholder="Buscar disciplina ou apostila..."
                      className="h-9 pl-9 text-xs bg-background/40"
                    />
                  </form>
                </div>
              </Reveal>
            </div>
          </div>

          <Reveal from="bottom" delay={50}>
            <ProgressSummaryRow
              disciplinas={{ ativas: new Set(apostilas.map((a) => a.category || 'Geral')).size, total: disciplinesTotal }}
              atividades={{ concluidas: apostilasConcluidas, total: apostilas.length }}
              exercicios={{ resolvidos: answeredExercises, total: totalExercises }}
              apostilas={{ lidas: apostilasConcluidas, total: apostilas.length }}
              loading={loading || loadingReadingProgress}
            />
          </Reveal>

          <section id="minhas-disciplinas" className="scroll-mt-24 rounded-2xl border border-border bg-card/40 p-4 sm:p-6 transition-all duration-500">
            <header className="flex flex-col gap-4 mb-6 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <h2 className="font-bold text-base">Minhas Disciplinas</h2>
                </div>
                <p className="text-[10px] text-muted-foreground pl-6">
                  {selectedSemester ? `Visualizando ${selectedSemester}º semestre` : 'Visualizando toda a grade curricular'}
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <SemesterFilter 
                  selectedSemester={selectedSemester} 
                  onSelect={(sem) => {
                    setSelectedSemester(sem);
                    if (sem) {
                      toast.success(`Semestre ${sem}º selecionado e salvo.`, {
                        description: "Suas preferências foram sincronizadas.",
                        duration: 2000,
                      });
                    } else {
                      toast.info("Visualizando toda a grade curricular.", {
                        duration: 2000,
                      });
                    }
                  }} 
                />

                <div className="relative w-full md:max-w-xs">
                  <label htmlFor="dashboard-disciplines-search" className="sr-only">
                    Buscar disciplina ou apostila
                  </label>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="dashboard-disciplines-search"
                    name="dashboard-disciplines-search"
                    type="search"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value.slice(0, 80))}
                    placeholder="Buscar disciplina..."
                    className="h-8 pl-8 pr-8 text-xs bg-background/50 border-primary/10"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Limpar busca"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </header>

            {loading ? (
              <DashboardSkeleton />
            ) : apostilas.length === 0 ? (

              <p className="text-sm text-muted-foreground py-8 text-center">Nenhuma apostila disponível.</p>
            ) : (
              <div id="apostilas" className="scroll-mt-24 space-y-6">
                <SubjectFolderGrid
                  apostilas={apostilas}
                  exerciseCounts={exerciseCounts}
                  stats={stats}
                  query={query}
                />
              </div>
            )}
          </section>





          <footer className="flex flex-col items-center justify-center gap-3 py-10 mt-6 border-t border-border/10 text-center text-[10px] text-muted-foreground/60 bg-gradient-to-b from-transparent to-primary/5 rounded-b-3xl">
            <TermsFooterLink variant="inline" />
            <div className="flex flex-col gap-1 items-center">
              <span className="font-medium tracking-wide">Desenvolvido por: Kaique Aurelio &amp; Decode Analytics</span>
            </div>
          </footer>
        </motion.main>
      </div>

      <AdSidebar />
    </div>
  );
}
