import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { BookOpen, Check, MessageCircle, PenLine, Trophy, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { firstWeekPlan, type FirstWeekApostila } from '@/lib/ano-novo';

const DISMISSED_KEY = 'decode_start_here_dismissed';
const STARTED_KEY = 'decode_start_here_started';
const ELLA_KEY = 'decode_start_here_ella';
const SEMESTER_KEY = 'academy-primeira-semana-semestre';

type Props = {
  apostilasIniciadas: number;
  answeredExercises: number;
  /** Apostilas reais publicadas (sem placeholder) para montar o caminho. */
  apostilas?: FirstWeekApostila[];
  readingProgress?: Record<string, { status: string } | undefined>;
  /** Semestre real do perfil; null = aluno escolhe no cartão. */
  profileSemester?: number | null;
};

const STEP_ICONS: Record<string, typeof BookOpen> = {
  'ler-primeira': BookOpen,
  'ler-segunda': BookOpen,
  'ler-terceira': BookOpen,
  'fechar-apostila': BookOpen,
  exercicios: PenLine,
  'exercicios-20': PenLine,
  ella: MessageCircle,
  simulado: Trophy,
  comunidade: Users,
};

/**
 * Comece por aqui, evoluído: caminho guiado da primeira semana
 * (7 dias) com as disciplinas reais do semestre do aluno. Cada
 * passo é clicável e só marca feito pelo uso real — leitura,
 * exercícios respondidos, simulado terminado, participação na
 * Comunidade, visita à Ella. Sem semestre no perfil, o aluno
 * escolhe no próprio cartão. Some quando a semana fecha ou quando
 * a pessoa fecha o cartão; quem já estudava antes de ver o cartão
 * não é incomodado (mesma regra de antes).
 */
export function StartHereCard({
  apostilasIniciadas,
  answeredExercises,
  apostilas = [],
  readingProgress = {},
  profileSemester = null,
}: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === 'true');
  const [ellaDone, setEllaDone] = useState(() => localStorage.getItem(ELLA_KEY) === 'true');
  const [chosenSemester, setChosenSemester] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(SEMESTER_KEY));
    return saved >= 1 && saved <= 8 ? saved : null;
  });
  const [simuladoDone, setSimuladoDone] = useState<boolean | null>(null);
  const [communityDone, setCommunityDone] = useState<boolean | null>(null);
  const [started] = useState(() => {
    const wasStarted = localStorage.getItem(STARTED_KEY) === 'true';
    if (!wasStarted && apostilasIniciadas === 0) localStorage.setItem(STARTED_KEY, 'true');
    return wasStarted || apostilasIniciadas === 0;
  });

  const semester = chosenSemester ?? profileSemester;

  useEffect(() => {
    if (!user || dismissed || !started) return;
    let active = true;
    Promise.all([
      supabase
        .from('weekly_simulados')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'finished')
        .limit(1),
      (supabase as any)
        .from('community_posts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
      (supabase as any)
        .from('community_replies')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ]).then(([simulado, posts, replies]) => {
      if (!active) return;
      if (!simulado.error) setSimuladoDone((simulado.data || []).length > 0);
      if (!posts.error && !replies.error) {
        setCommunityDone((posts.count || 0) + (replies.count || 0) > 0);
      }
    });
    return () => { active = false; };
  }, [user, dismissed, started]);

  const plan = useMemo(
    () =>
      firstWeekPlan({
        semester,
        apostilas,
        readingProgress,
        answeredExercises,
        ellaVisited: ellaDone,
        simuladoDone,
        communityDone,
      }),
    [semester, apostilas, readingProgress, answeredExercises, ellaDone, simuladoDone, communityDone],
  );

  if (dismissed || !started || plan.doneCount === plan.steps.length) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, 'true');
    setDismissed(true);
  };

  const chooseSemester = (value: number) => {
    setChosenSemester(value);
    localStorage.setItem(SEMESTER_KEY, String(value));
  };

  const openStep = (step: (typeof plan.steps)[number]) => {
    if (step.key === 'ella') {
      localStorage.setItem(ELLA_KEY, 'true');
      setEllaDone(true);
    }
    if (step.href === '/dashboard#minhas-disciplinas') {
      document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigateWithViewTransition(navigate, step.href);
  };

  return (
    <section aria-label="Comece por aqui" className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Comece por aqui: sua primeira semana</h2>
          <p className="text-sm text-muted-foreground">
            Um passo por dia, com as disciplinas{' '}
            {semester ? `do seu ${semester}º semestre` : 'do seu semestre'}.{' '}
            {plan.doneCount} de {plan.steps.length} feitos
            {plan.currentDay ? ` · você está no dia ${plan.currentDay}` : ''}.
          </p>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Fechar" onClick={dismiss}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <Progress
        value={Math.round((plan.doneCount / plan.steps.length) * 100)}
        className="mt-3 h-1.5"
        aria-label={`Primeira semana: ${plan.doneCount} de ${plan.steps.length} passos feitos`}
      />

      {!profileSemester && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground" id="primeira-semana-semestre-label">
            Seu semestre:
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="primeira-semana-semestre-label">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
              <Button
                key={value}
                size="sm"
                variant={semester === value ? 'default' : 'outline'}
                className="h-7 w-9 px-0 text-xs"
                aria-pressed={semester === value}
                aria-label={`${value}º semestre`}
                onClick={() => chooseSemester(value)}
              >
                {value}º
              </Button>
            ))}
          </div>
          {!semester && (
            <span className="text-xs text-muted-foreground">
              Escolha pra montar o caminho com suas disciplinas.
            </span>
          )}
        </div>
      )}

      {plan.usedGeneralCollection && (
        <p className="mt-3 text-xs text-muted-foreground">
          Ainda não há apostila publicada do {semester}º semestre, então o caminho usa o acervo
          geral por enquanto.
        </p>
      )}

      <ol className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {plan.steps.map((step) => {
          const Icon = STEP_ICONS[step.key] || BookOpen;
          const isCurrent = plan.currentDay === step.day;
          return (
            <li key={step.key}>
              <button
                type="button"
                onClick={() => openStep(step)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex w-full items-start gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:border-primary/50 ${
                  isCurrent ? 'border-primary/50' : 'border-border'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    step.done ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                  }`}
                >
                  {step.done ? <Check className="h-4 w-4" /> : step.day}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Dia {step.day}
                    {isCurrent ? ' · hoje' : ''}
                  </span>
                  <span className={`block text-sm font-medium ${step.done ? 'text-muted-foreground line-through' : ''}`}>
                    {step.title}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{step.hint}</span>
                </span>
                <Icon className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
