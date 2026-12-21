import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Trophy, Target, Zap, PenLine, ArrowRight, MessageCircle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useContinueWhereLeft } from '@/hooks/useContinueWhereLeft';
import { getEllaAvatarUrl } from '@/lib/ellaAvatar';
import { streakWithFreezes } from '@/lib/ritmo-estudo';
import { WEEKLY_GOALS, weekStartIso } from '@/lib/study-increments';
import {
  companionMessage,
  milestoneCelebrations,
  pendingCelebration,
} from '@/lib/gamificacao';

interface HeroGreetingCardProps {
  name: string;
  overallProgress: number;
  totalApostilas: number;
  totalAnswered: number;
  loading?: boolean;
  /** Nível real do aluno (user_xp), para comemoração de marco. */
  level?: number;
  /** Disciplinas com todas as apostilas concluídas de verdade. */
  completedDisciplines?: string[];
}

interface CompanionData {
  streakDays: number;
  freezesAvailable: number;
  weeklyRemaining: { exercises: number; chapters: number; minutes: number };
  weeklyComplete: boolean;
}

/**
 * Card de saudação com a Ella companheira: frase por regra local usando
 * só dado real do aluno (onde parou, sequência, folga, desafio da
 * semana) — sem chamar IA, sem inventar número. Marco real (nível,
 * disciplina concluída, 7 dias seguidos) é comemorado uma única vez,
 * dispensável, sem spam.
 */
export function HeroGreetingCard({
  name,
  overallProgress,
  totalApostilas,
  totalAnswered,
  loading = false,
  level,
  completedDisciplines,
}: HeroGreetingCardProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items: continueItems } = useContinueWhereLeft(1);
  const [companion, setCompanion] = useState<CompanionData | null>(null);
  const [celebrationDismissed, setCelebrationDismissed] = useState(false);
  const firstName = loading ? 'Carregando…' : name.trim().split(' ')[0] || 'estudante';
  const hour = new Date().getHours();

  const greeting = useMemo(() => {
    if (hour < 5) return 'Boa noite';
    if (hour < 12) return 'Bom dia';
    if (hour < 18) return 'Boa tarde';
    return 'Boa noite';
  }, [hour]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    supabase
      .from('study_history')
      .select('date, exercises_completed, chapters_completed, time_spent_minutes')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(365)
      .then(({ data, error }) => {
        if (!active || error) return;
        const rows = data || [];
        const streak = streakWithFreezes(rows.map((r) => r.date));
        const weekStart = weekStartIso();
        const weekRows = rows.filter((r) => r.date >= weekStart);
        const totals = {
          exercises: weekRows.reduce((s, r) => s + (r.exercises_completed || 0), 0),
          chapters: weekRows.reduce((s, r) => s + (r.chapters_completed || 0), 0),
          minutes: weekRows.reduce((s, r) => s + (r.time_spent_minutes || 0), 0),
        };
        setCompanion({
          streakDays: streak.streak,
          freezesAvailable: streak.freezesAvailable,
          weeklyRemaining: {
            exercises: Math.max(0, WEEKLY_GOALS.exercises - totals.exercises),
            chapters: Math.max(0, WEEKLY_GOALS.chapters - totals.chapters),
            minutes: Math.max(0, WEEKLY_GOALS.minutes - totals.minutes),
          },
          weeklyComplete:
            totals.exercises >= WEEKLY_GOALS.exercises &&
            totals.chapters >= WEEKLY_GOALS.chapters &&
            totals.minutes >= WEEKLY_GOALS.minutes,
        });
      });
    return () => { active = false; };
  }, [user]);

  const lastApostila = continueItems.find((item) => item.kind === 'apostila');
  const ella = companion
    ? companionMessage({
        lastApostilaTitle: lastApostila?.title,
        lastApostilaHref: lastApostila?.href,
        streakDays: companion.streakDays,
        freezesAvailable: companion.freezesAvailable,
        weeklyRemaining: companion.weeklyRemaining,
        weeklyComplete: companion.weeklyComplete,
        totalAnswered,
        overallProgress,
      })
    : null;

  const seenStorageKey = user ? `academy-marcos-vistos-${user.id}` : null;
  const celebrations = useMemo(
    () =>
      milestoneCelebrations({
        level,
        streakDays: companion?.streakDays,
        completedDisciplines,
      }),
    [level, companion?.streakDays, completedDisciplines],
  );
  const pending = useMemo(() => {
    if (!companion || !seenStorageKey) return { celebration: null, allKeys: [] as string[] };
    let seen: string[] = [];
    try {
      const raw = localStorage.getItem(seenStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) seen = parsed.filter((k) => typeof k === 'string');
    } catch {
      seen = [];
    }
    return pendingCelebration(celebrations, seen);
  }, [companion, seenStorageKey, celebrations]);

  const dismissCelebration = () => {
    if (seenStorageKey) {
      try {
        localStorage.setItem(seenStorageKey, JSON.stringify(pending.allKeys));
      } catch {
        /* aparelho sem armazenamento: comemoração some nesta sessão */
      }
    }
    setCelebrationDismissed(true);
  };

  const motivation = useMemo(() => {
    if (overallProgress > 80) return "Você já passou da maior parte. Falta pouco pra fechar.";
    if (overallProgress > 50) return "Você está num ritmo bom. Bora pro próximo assunto?";
    if (totalAnswered > 0) return "Bom te ver de volta. Continua de onde parou.";
    return "Que tal começar com uma apostila ou um exercício rápido?";
  }, [overallProgress, totalAnswered]);

  const dailyFocus = overallProgress === 0
    ? 'Começar com 1 exercício'
    : overallProgress < 60
      ? 'Avançar mais 10%'
      : 'Consolidar o ritmo';
  const nextStep = totalAnswered === 0
    ? 'Resolver seu primeiro exercício'
    : overallProgress < 40
      ? 'Ler uma apostila'
      : 'Revisar seus erros';

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card text-card-foreground p-6 sm:p-8">
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-4 max-w-xl">
          <p className="text-xs font-medium text-muted-foreground">Seus estudos</p>

          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              {greeting}, {firstName}!
            </h1>
            {ella ? (
              <div className="flex items-start gap-3 pt-1">
                <img
                  src={getEllaAvatarUrl()}
                  alt="Ella Ribeiro, sua companheira de estudo"
                  className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
                  width="44"
                  height="44"
                  decoding="async"
                  loading="lazy"
                />
                <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                  <span className="font-semibold text-foreground">Ella: </span>
                  {ella.message}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm sm:text-base max-w-md leading-relaxed">
                {motivation}
              </p>
            )}
          </div>

          {pending.celebration && !celebrationDismissed && (
            <div
              className="flex items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3"
              role="status"
            >
              <div>
                <p className="text-sm font-semibold">{pending.celebration.title}</p>
                <p className="text-sm text-muted-foreground">{pending.celebration.message}</p>
              </div>
              <button
                type="button"
                onClick={dismissCelebration}
                aria-label="Dispensar comemoração"
                className="shrink-0 rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="flex items-center gap-2 bg-muted/30 px-3 py-2 rounded-xl border border-border/40">
              <Zap className="h-4 w-4 text-warning fill-warning/20" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none">Meta Diária</span>
                <span className="text-xs font-bold text-foreground">{dailyFocus}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-muted/30 px-3 py-2 rounded-xl border border-border/40">
              <Target className="h-4 w-4 text-primary" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none">Próxima Aula</span>
                <span className="text-xs font-bold text-foreground">{nextStep}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {ella && (
              <button
                type="button"
                onClick={() => {
                  if (ella.actionHref.startsWith('/dashboard#')) {
                    document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  } else {
                    navigateWithViewTransition(navigate, ella.actionHref);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2.5 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {ella.actionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <PenLine className="h-3.5 w-3.5" />
              Abrir trilha de estudo
            </button>
            <button
              type="button"
              onClick={() => navigateWithViewTransition(navigate, '/ella')}
              className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <MessageCircle className="h-3.5 w-3.5 text-accent" />
              Falar com Ella
            </button>
          </div>
        </div>

        <div className="flex w-full flex-row gap-3 md:w-auto md:flex-col md:gap-4">
          <Card className="flex flex-col items-center justify-center p-4 bg-muted/20 border-primary/20 min-w-0 flex-1 rounded-lg shadow-none md:min-w-[120px] md:flex-none">
            <Trophy className="h-6 w-6 text-primary mb-2" />
            <span className="text-2xl font-bold text-foreground">{loading ? '…' : `${overallProgress}%`}</span>
            <span className="text-[10px] font-bold text-muted-foreground uppercase">Concluído</span>
          </Card>
          <Card className="flex flex-col items-center justify-center p-4 bg-muted/20 border-accent/20 min-w-0 flex-1 rounded-lg shadow-none md:min-w-[120px] md:flex-none">
            <PenLine className="h-6 w-6 text-accent mb-2" />
            <span className="text-2xl font-bold text-foreground">{loading ? '…' : totalAnswered}</span>
            <span className="text-[10px] font-bold text-muted-foreground uppercase">Exercícios</span>
          </Card>
        </div>
      </div>
    </div>
  );
}
