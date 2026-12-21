import { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Progress } from '@/components/ui/progress';
import { weekStartIso, weeklyProgress, type WeeklyTotals } from '@/lib/study-increments';

/** Desafio da semana com progresso real do study_history (segunda a domingo). */
export function WeeklyChallengeCard() {
  const { user } = useAuth();
  const [totals, setTotals] = useState<WeeklyTotals | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    supabase
      .from('study_history')
      .select('exercises_completed, chapters_completed, time_spent_minutes')
      .eq('user_id', user.id)
      .gte('date', weekStartIso())
      .then(({ data, error }) => {
        if (!active || error) return;
        const rows = data || [];
        setTotals({
          exercises: rows.reduce((s, r) => s + (r.exercises_completed || 0), 0),
          chapters: rows.reduce((s, r) => s + (r.chapters_completed || 0), 0),
          minutes: rows.reduce((s, r) => s + (r.time_spent_minutes || 0), 0),
        });
      });
    return () => { active = false; };
  }, [user]);

  if (!totals) return null;
  const progress = weeklyProgress(totals);

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Desafio da semana">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Target className="h-4 w-4 text-primary" /> Desafio da semana
        </h2>
        <span className="text-sm font-semibold">{progress.overall}%</span>
      </div>
      {progress.complete ? (
        <p className="mt-2 text-sm text-muted-foreground">Desafio cumprido. Bom trabalho — semana que vem tem outro.</p>
      ) : (
        <div className="mt-3 space-y-2">
          {progress.parts.map((part) => (
            <div key={part.key}>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{part.label}</span>
                <span>{Math.min(part.done, part.goal)} de {part.goal}</span>
              </div>
              <Progress value={part.percent} className="mt-1 h-1.5" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
