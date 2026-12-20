import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Flame, Target } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  DAILY_GOAL_OPTIONS, MASTERY_LABEL, dailyGoalProgress, masteryByDiscipline,
  reviewForecast, streakWithFreezes,
} from '@/lib/ritmo-estudo';

type Props = {
  apostilas: Array<{ id: string; category?: string | null }>;
  readingProgress: Record<string, { status: string } | undefined>;
};

/**
 * Seu ritmo: folga da sequência conquistada estudando, domínio por
 * disciplina com próximo passo, meta diária ajustável e previsão de
 * revisões — tudo de dados reais (study_history, leitura, flashcards).
 */
export function RitmoEstudoCard({ apostilas, readingProgress }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [studyDays, setStudyDays] = useState<string[] | null>(null);
  const [minutesToday, setMinutesToday] = useState(0);
  const [nextReviews, setNextReviews] = useState<Array<string | null>>([]);
  const [goal, setGoal] = useState<number>(() => {
    const saved = Number(localStorage.getItem('academy-meta-diaria-min'));
    return DAILY_GOAL_OPTIONS.includes(saved as typeof DAILY_GOAL_OPTIONS[number]) ? saved : 20;
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    Promise.all([
      supabase.from('study_history').select('date, time_spent_minutes').eq('user_id', user.id).order('date', { ascending: false }).limit(365),
      supabase.from('flashcards').select('next_review').eq('user_id', user.id).not('front', 'ilike', '[Teste%'),
    ]).then(([history, cards]) => {
      if (!active) return;
      const rows = history.data || [];
      setStudyDays(rows.map((r) => r.date));
      setMinutesToday(rows.filter((r) => r.date === todayIso).reduce((s, r) => s + (r.time_spent_minutes || 0), 0));
      setNextReviews((cards.data || []).map((c) => c.next_review));
    });
    return () => { active = false; };
  }, [user]);

  if (!studyDays) return null;
  const streak = streakWithFreezes(studyDays);
  const mastery = masteryByDiscipline(apostilas, readingProgress).slice(0, 4);
  const goalProgress = dailyGoalProgress(minutesToday, goal);
  const forecast = reviewForecast(nextReviews).filter((b) => b.count > 0);

  const chooseGoal = (minutes: number) => {
    setGoal(minutes);
    localStorage.setItem('academy-meta-diaria-min', String(minutes));
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Seu ritmo de estudo">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Flame className="h-4 w-4 text-primary" /> Seu ritmo
      </h2>

      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm">
            <strong>{streak.streak} {streak.streak === 1 ? 'dia' : 'dias'} seguidos</strong>
            {streak.freezesAvailable > 0 && (
              <span className="text-muted-foreground"> · {streak.freezesAvailable} folga{streak.freezesAvailable > 1 ? 's' : ''} guardada{streak.freezesAvailable > 1 ? 's' : ''} pra um dia difícil</span>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            A cada 7 dias seguidos você ganha 1 folga: um dia sem estudar não zera sua sequência.
          </p>

          <div className="mt-4">
            <p className="flex items-center gap-1.5 text-xs font-medium">
              <Target className="h-3.5 w-3.5 text-primary" />
              Meta de hoje: {minutesToday} de {goal} minutos
              {goalProgress.complete ? ' — cumprida' : ` · faltam ${goalProgress.remaining}`}
            </p>
            <Progress value={goalProgress.percent} className="mt-1.5 h-1.5" />
            <div className="mt-2 flex gap-1.5" role="group" aria-label="Escolher meta diária em minutos">
              {DAILY_GOAL_OPTIONS.map((minutes) => (
                <Button key={minutes} size="sm" variant={goal === minutes ? 'default' : 'outline'} className="h-7 px-2 text-xs" onClick={() => chooseGoal(minutes)}>
                  {minutes} min
                </Button>
              ))}
            </div>
          </div>

          {forecast.length > 0 && (
            <p className="mt-4 flex items-start gap-1.5 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              Revisões chegando: {forecast.map((b) => `${b.count} ${b.label}`).join(' · ')}
            </p>
          )}
        </div>

        <div>
          <p className="text-xs font-medium">Domínio por disciplina</p>
          {mastery.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Comece uma apostila e seu domínio aparece aqui.</p>
          ) : (
            <ul className="mt-2 space-y-2.5">
              {mastery.map((d) => (
                <li key={d.category}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{d.category}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{MASTERY_LABEL[d.level]} · {d.percent}%</span>
                  </div>
                  <Progress value={d.percent} className="mt-1 h-1.5" />
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate('/apostilas')}>
            Continuar estudando
          </Button>
        </div>
      </div>
    </section>
  );
}
