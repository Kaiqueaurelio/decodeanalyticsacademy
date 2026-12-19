import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { evaluateBadgeCriteria, levelFromXp } from '@/lib/student-stats';

type Badge = { id: string; name: string; description: string | null; icon: string; criteria: string | null; xp_reward: number };
type UserBadge = { id: string; badge_id: string; earned_at: string };
type Streak = { current_streak: number; longest_streak: number; last_study_date: string | null };
type XP = { xp_points: number; level: number };
type StudyGoal = { id: string; title: string; description: string; progress: number; total: number; type: 'chapter' | 'exercise' | 'streak' | 'custom'; completed: boolean; metric: string; frequency?: string; category?: string };
type Milestone = { id: string; title: string; description: string | null; category: string; achieved_at: string | null; requirement_type: string; requirement_value: number; reward_type: string | null; icon?: string };
type StudyHistory = { date: string; xp_gained: number; chapters_completed: number; exercises_completed: number; time_spent_minutes: number };
type StreakRpcResult = { current_streak?: number; longest_streak?: number; last_study_date?: string | null };
type BadgeAwardResult = { awarded?: boolean; badge_id?: string | null };


export function useGamification() {
  const { user } = useAuth();
  const [xp, setXp] = useState<XP>({ xp_points: 0, level: 1 });
  const [streak, setStreak] = useState<Streak>({ current_streak: 0, longest_streak: 0, last_study_date: null });
  const [goals, setGoals] = useState<StudyGoal[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [userBadges, setUserBadges] = useState<UserBadge[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [history, setHistory] = useState<StudyHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [realCounts, setRealCounts] = useState({ flashcards: 0, annotations: 0, pomodoro: 0 });
  const [answerStats, setAnswerStats] = useState<{ total: number; byApostila: Record<string, { hits: number; errors: number }> }>({ total: 0, byApostila: {} });
  const [completionCounts, setCompletionCounts] = useState({ completions: 0, published: 0 });



  const calcLevel = levelFromXp;
  const xpForNextLevel = (level: number) => level * 100;

  const loadAll = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    const countOf = async (table: string) => {
      let q = (supabase as any).from(table).select('id', { count: 'exact', head: true }).eq('user_id', user.id);
      // Cartão semeado de teste não conta para conquista nem contador.
      if (table === 'flashcards') q = q.not('front', 'ilike', '[Teste%');
      const { count } = await q;
      return count ?? 0;
    };
    const [xpRes, streakRes, badgesRes, ubRes, goalsRes, milestonesRes, historyRes, fcCount, annCount, pomCount, statsRes, completionsRes, publishedRes] = await Promise.all([
      supabase.from('user_xp').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('study_streaks').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('badges').select('*'),
      supabase.from('user_badges').select('*').eq('user_id', user.id),
      supabase.from('study_goals').select('*').eq('user_id', user.id).eq('status', 'active'),
      supabase.from('study_milestones').select('*').eq('user_id', user.id),
      supabase.from('study_history').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(365),
      countOf('flashcards'), countOf('annotations'), countOf('pomodoro_sessions'),
      // Fonte única de respostas: mesma RPC do dashboard/desempenho/perfil.
      supabase.rpc('get_dashboard_stats', { _user_id: user.id }),
      (supabase as any).from('apostila_completions').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('apostilas').select('id', { count: 'exact', head: true }).eq('published', true),
    ]);
    setRealCounts({ flashcards: fcCount, annotations: annCount, pomodoro: pomCount });
    const rawStats = (statsRes as any)?.data;
    if (rawStats && typeof rawStats === 'object') {
      const byApostila: Record<string, { hits: number; errors: number }> = {};
      for (const [id, raw] of Object.entries(rawStats.byApostila || {})) {
        const r = raw as { hits?: number; errors?: number };
        byApostila[id] = { hits: Number(r?.hits) || 0, errors: Number(r?.errors) || 0 };
      }
      setAnswerStats({ total: Number(rawStats.total) || 0, byApostila });
    }
    setCompletionCounts({ completions: completionsRes?.count ?? 0, published: publishedRes?.count ?? 0 });

    // Nível sempre derivado dos pontos (fonte única): evita divergência
    // entre telas quando a coluna level do banco está desatualizada.
    if (xpRes.data) setXp({ xp_points: xpRes.data.xp_points, level: calcLevel(xpRes.data.xp_points) });
    if (streakRes.data) setStreak({ current_streak: streakRes.data.current_streak, longest_streak: streakRes.data.longest_streak, last_study_date: streakRes.data.last_study_date });
    
    if (goalsRes.data && goalsRes.data.length > 0) {
      setGoals(goalsRes.data.map(g => {
        const metadata = (g.metadata && typeof g.metadata === 'object' && !Array.isArray(g.metadata))
          ? g.metadata as { title?: string; description?: string }
          : null;
        return {
          id: g.id,
          title: metadata?.title || (g.type === 'daily' ? 'Meta Diária' : 'Meta Personalizada'),
          description: metadata?.description || `Meta de ${g.target_value} ${g.metric}`,
          progress: g.current_value ?? 0,
          total: g.target_value,
          type: g.metric as StudyGoal['type'],
          completed: g.status === 'completed',
          metric: g.metric
        };
      }));
    } else {
      setGoals([]);
    }

    if (milestonesRes.data) {
      setMilestones(milestonesRes.data as Milestone[]);
    }

    if (historyRes.data) {
      setHistory(historyRes.data.map(h => ({
        date: h.date,
        xp_gained: h.xp_gained ?? 0,
        chapters_completed: h.chapters_completed ?? 0,
        exercises_completed: h.exercises_completed ?? 0,
        time_spent_minutes: h.time_spent_minutes ?? 0,
      })));
    }

    if (badgesRes.data) setBadges(badgesRes.data as Badge[]);
    if (ubRes.data) setUserBadges(ubRes.data as UserBadge[]);
    setLoading(false);

  }, [user]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const addXP = useCallback(async (points: number) => {
    if (!user) return;
    const clampedPoints = Math.min(Math.max(1, points), 100);
    const newPoints = xp.xp_points + clampedPoints;
    const newLevel = calcLevel(newPoints);
    const leveledUp = newLevel > xp.level;

    const { error } = await supabase.rpc('increment_xp', {
      _user_id: user.id, _amount: clampedPoints
    });

    if (!error) {
      setXp({ xp_points: newPoints, level: newLevel });
      await supabase.rpc('log_study_activity', {
        _user_id: user.id,
        _xp: clampedPoints
      });
      if (leveledUp) toast.success(`🎉 Nível ${newLevel}! +${clampedPoints} XP`, { id: 'xp-toast' });
      else toast.success(`+${clampedPoints} XP`, { id: 'xp-toast' });
    }
  }, [user, xp]);

  const updateStreak = useCallback(async () => {
    if (!user) return;
    const { data: updatedStreak, error } = await supabase.rpc('record_study_streak', {
      _user_id: user.id,
    });

    if (error || !updatedStreak) {
      toast.error('Não foi possível atualizar seu streak agora. Tente novamente.');
      return;
    }

    const row = updatedStreak as StreakRpcResult;
    const newCurrent = Number(row?.current_streak ?? 0);
    const newLongest = Number(row?.longest_streak ?? 0);
    const newLastDate = typeof row?.last_study_date === 'string' ? row.last_study_date : null;

    setStreak({
      current_streak: newCurrent,
      longest_streak: newLongest,
      last_study_date: newLastDate,
    });

    if (newCurrent > streak.current_streak) {
      // Uma vez por dia/sessão: várias telas chamam updateStreak ao montar
      // e o toast duplicava/empilhava sobre o conteúdo.
      const toastKey = `decode_streak_toast_${new Date().toISOString().slice(0, 10)}`;
      if (!sessionStorage.getItem(toastKey)) {
        sessionStorage.setItem(toastKey, '1');
        toast.success(`🔥 Streak de ${newCurrent} ${newCurrent === 1 ? 'dia' : 'dias'}!`, { id: 'streak-toast', position: 'bottom-center' });
      }
    }
    
    // Log history
    await supabase.rpc('log_study_activity', {
      _user_id: user.id,
      _minutes: 5 // Default study activity
    });
  }, [user, streak]);

  const checkAndAwardBadge = useCallback(async (criteria: string) => {
    if (!user) return;
    const badge = badges.find(b => b.criteria === criteria);
    if (!badge) return;
    const alreadyHas = userBadges.some(ub => ub.badge_id === badge.id);
    if (alreadyHas) return;

    const { data: awardResult, error } = await supabase.rpc('award_badge', {
      _criteria: criteria,
    });
    const result = awardResult as BadgeAwardResult | null;
    if (!error && result?.awarded) {
      setUserBadges(prev => [...prev, { id: result.badge_id || '', badge_id: badge.id, earned_at: new Date().toISOString() }]);
      await loadAll();
      toast.success(`🏆 Conquista: ${badge.icon} ${badge.name}!`);
    }
  }, [user, badges, userBadges, addXP, loadAll]);

  const updateGoal = useCallback(async (goalId: string, increment: number) => {
    if (!user) return;
    const goal = goals.find(g => g.id === goalId);
    if (!goal) return;

    const { data, error } = await supabase
      .from('study_goals')
      .update({ current_value: goal.progress + increment })
      .eq('id', goalId)
      .select()
      .single();

    if (!error && data) {
      setGoals(prev => prev.map(g => g.id === goalId ? { ...g, progress: data.current_value ?? 0 } : g));
      if ((data.current_value ?? 0) >= data.target_value && data.status !== 'completed') {
        await supabase.from('study_goals').update({ status: 'completed' }).eq('id', goalId);
        toast.success(`🎯 Meta Concluída: ${goal.title}!`);
      }
      
      // Log activity to history
      await supabase.rpc('log_study_activity', {
        _user_id: user.id,
        _chapters: goal.metric === 'chapters' ? increment : 0,
        _exercises: goal.metric === 'exercises' ? increment : 0
      });
    }
  }, [user, goals]);

  const addGoal = useCallback(async (newGoal: Partial<StudyGoal>) => {
    if (!user) return;
    const { data, error } = await supabase
      .from('study_goals')
      .insert([{
        user_id: user.id,
        type: newGoal.type || 'custom',
        metric: newGoal.metric || 'custom',
        target_value: newGoal.total || 0,
        current_value: 0,
        status: 'active',
        metadata: { 
          title: newGoal.title, 
          description: newGoal.description,
          frequency: newGoal.frequency,
          category: newGoal.category
        }
      }])
      .select()
      .single();

    if (!error && data) {
      loadAll();
      toast.success('Meta de estudo criada com sucesso!');
    } else {
      toast.error('Erro ao criar meta.');
    }
  }, [user, loadAll]);

  // Conquista só aparece se o progresso real sustenta o critério, com a
  // mesma regra do award_badge no servidor (respostas reais via RPC, não
  // study_history — que não é gravado ao responder e prendia tudo em 1/10).
  const criteriaMet = evaluateBadgeCriteria({
    totalAnswers: answerStats.total,
    byApostila: answerStats.byApostila,
    currentStreak: streak.current_streak,
    longestStreak: streak.longest_streak,
    flashcards: realCounts.flashcards,
    annotations: realCounts.annotations,
    pomodoro: realCounts.pomodoro,
    completions: completionCounts.completions,
    publishedApostilas: completionCounts.published,
  });
  const earnedBadgeIds = badges
    .filter((b) => b.criteria && criteriaMet[b.criteria] === true)
    .map((b) => b.id);

  return {
    xp, streak, goals, badges, userBadges, milestones, history, earnedBadgeIds, loading,
    addXP, updateStreak, checkAndAwardBadge, updateGoal, addGoal, loadAll,
    xpForNextLevel, calcLevel
  };
}
