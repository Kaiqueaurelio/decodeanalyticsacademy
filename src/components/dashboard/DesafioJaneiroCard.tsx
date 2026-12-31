import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Flame, Loader2, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { getEllaAvatarUrl } from '@/lib/ellaAvatar';
import { DAILY_GOAL_OPTIONS } from '@/lib/ritmo-estudo';
import { isPushEnabled } from '@/lib/push';
import {
  JANUARY_CHALLENGE_DAYS,
  challengeEllaMessage,
  januaryChallengeEdition,
  januaryChallengeProgress,
  sortChallengeRanking,
  type ChallengeRankingEntry,
  type JanuaryChallengeProgress,
} from '@/lib/ano-novo';

type Participation = { daily_goal_minutes: number; joined_at: string };

type CardState =
  | { status: 'loading' }
  | { status: 'pending' }
  | {
      status: 'ready';
      participation: Participation | null;
      ranking: ChallengeRankingEntry[];
      progress: JanuaryChallengeProgress;
    };

function formatDay(iso: string) {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
}

function savedGoal(): number {
  const saved = Number(localStorage.getItem('academy-meta-diaria-min'));
  return (DAILY_GOAL_OPTIONS as readonly number[]).includes(saved) ? saved : 20;
}

/**
 * Desafio de janeiro — 21 dias de estudo com participação real.
 *
 * Entrar grava a participação no servidor (challenge_participants,
 * RLS: só a própria linha); a meta diária é a escolhida pelo aluno
 * e fica salva na participação. Dias, sequência e ranking vêm de
 * dados reais (study_history + XP datado) e só de quem entrou.
 * Fora da janela, mostra encerrado/próxima edição sem inventar.
 * Push nunca é ativado aqui: só informamos se o lembrete que o
 * aluno já ligou no sininho está ativo neste aparelho.
 */
export function DesafioJaneiroCard({ variant = 'dashboard' }: { variant?: 'dashboard' | 'comunidade' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [edition] = useState(() => januaryChallengeEdition());
  const [state, setState] = useState<CardState>({ status: 'loading' });
  const [goalChoice, setGoalChoice] = useState<number>(() => savedGoal());
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [pushOn, setPushOn] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [participationRes, rankingRes, historyRes] = await Promise.all([
        // Tabela nova (migration do desafio): ainda não está nos tipos gerados.
        (supabase as any)
          .from('challenge_participants')
          .select('daily_goal_minutes, joined_at')
          .eq('user_id', user.id)
          .eq('edition', edition.edition)
          .maybeSingle(),
        (supabase as any).rpc('get_challenge_ranking', {
          _edition: edition.edition,
          _limit: variant === 'comunidade' ? 5 : 10,
        }),
        supabase
          .from('study_history')
          .select('date, exercises_completed, chapters_completed, time_spent_minutes, xp_gained')
          .eq('user_id', user.id)
          .gte('date', edition.startIso)
          .lte('date', edition.endIso),
      ]);
      if (participationRes.error || rankingRes.error || !Array.isArray(rankingRes.data)) {
        setState({ status: 'pending' });
        return;
      }
      const participation = (participationRes.data as Participation | null) ?? null;
      const goal = participation?.daily_goal_minutes || savedGoal();
      setGoalChoice(goal);
      const progress = januaryChallengeProgress(
        (historyRes.data || []).map((row) => ({
          date: row.date,
          minutes: row.time_spent_minutes,
          exercises: row.exercises_completed,
          chapters: row.chapters_completed,
          xp: row.xp_gained,
        })),
        edition,
        goal,
      );
      setState({
        status: 'ready',
        participation,
        ranking: sortChallengeRanking(
          (rankingRes.data as ChallengeRankingEntry[]).map((entry) => ({
            user_id: entry.user_id,
            full_name: entry.full_name || 'Aluno',
            days_studied: Number(entry.days_studied) || 0,
            xp: Number(entry.xp) || 0,
            minutes: Number(entry.minutes) || 0,
            exercises: Number(entry.exercises) || 0,
          })),
        ),
        progress,
      });
    } catch {
      setState({ status: 'pending' });
    }
  }, [user, edition, variant]);

  useEffect(() => {
    void load();
    // Só lê o estado do opt-in existente; nunca ativa push sozinho.
    isPushEnabled().then(setPushOn).catch(() => setPushOn(null));
  }, [load]);

  if (!user) return null;

  const joined = state.status === 'ready' && !!state.participation;
  const ella =
    state.status === 'ready'
      ? challengeEllaMessage({
          edition,
          joined,
          goalMinutes: goalChoice,
          progress: state.progress,
        })
      : null;

  const chooseGoal = async (minutes: number) => {
    setGoalChoice(minutes);
    localStorage.setItem('academy-meta-diaria-min', String(minutes));
    if (!joined || busy) return;
    setBusy(true);
    const { error } = await (supabase as any)
      .from('challenge_participants')
      .update({ daily_goal_minutes: minutes })
      .eq('user_id', user.id)
      .eq('edition', edition.edition);
    setBusy(false);
    if (error) {
      toast.error('Não foi possível salvar a nova meta agora.');
      void load();
      return;
    }
    toast.success(`Meta do desafio ajustada para ${minutes} minutos por dia.`);
    void load();
  };

  const join = async () => {
    if (busy) return;
    setBusy(true);
    const { error } = await (supabase as any).from('challenge_participants').insert({
      user_id: user.id,
      edition: edition.edition,
      daily_goal_minutes: goalChoice,
    });
    setBusy(false);
    if (error) {
      toast.error('Não foi possível entrar no desafio agora. Tente de novo em instantes.');
      return;
    }
    localStorage.setItem('academy-meta-diaria-min', String(goalChoice));
    toast.success('Você entrou no Desafio de janeiro. A Ella te espera todo dia.');
    void load();
  };

  const leave = async () => {
    if (busy) return;
    setBusy(true);
    const { error } = await (supabase as any)
      .from('challenge_participants')
      .delete()
      .eq('user_id', user.id)
      .eq('edition', edition.edition);
    setBusy(false);
    setConfirmLeave(false);
    if (error) {
      toast.error('Não foi possível sair do desafio agora.');
      return;
    }
    toast.success('Você saiu do desafio. Seu estudo continua contando normalmente.');
    void load();
  };

  const phaseLabel =
    edition.phase === 'inscricoes'
      ? `Inscrições abertas · começa ${formatDay(edition.startIso)}`
      : edition.phase === 'ativo'
        ? `Dia ${edition.dayOfChallenge} de ${JANUARY_CHALLENGE_DAYS} · até ${formatDay(edition.endIso)}`
        : `Edição encerrada · próxima em janeiro de ${edition.year + 1}`;

  return (
    <section
      id="desafio-janeiro"
      className="scroll-mt-24 rounded-xl border border-border bg-card p-4"
      aria-label="Desafio de janeiro"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
          Desafio de janeiro · {JANUARY_CHALLENGE_DAYS} dias de estudo
        </h2>
        <span className="text-xs text-muted-foreground">{phaseLabel}</span>
      </div>

      {state.status === 'loading' && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Carregando o desafio…
        </p>
      )}

      {state.status === 'pending' && (
        <div className="mt-3">
          <p className="text-sm text-muted-foreground">
            O desafio está sendo ativado no servidor. Assim que ativar, você entra por aqui e
            seus dias de estudo de {formatDay(edition.startIso)} a {formatDay(edition.endIso)}{' '}
            contam de verdade. Nada é marcado antes da ativação.
          </p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="mt-3 space-y-3">
          {variant === 'dashboard' && ella && (
            <div className="flex items-start gap-3">
              <img
                src={getEllaAvatarUrl()}
                alt="Ella Ribeiro, sua companheira de estudo"
                className="h-10 w-10 shrink-0 rounded-full border border-border object-cover"
                width="40"
                height="40"
                loading="lazy"
                decoding="async"
              />
              <p className="min-w-0 text-sm leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">Ella: </span>
                {ella.message}
              </p>
            </div>
          )}

          {joined ? (
            <div>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <strong>
                  {state.progress.daysStudied} de {JANUARY_CHALLENGE_DAYS} dias estudados
                </strong>
                {state.progress.streak >= 2 && (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Flame aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                    {state.progress.streak} dias seguidos
                  </span>
                )}
                <span className="text-muted-foreground">
                  · meta batida em {state.progress.goalDays}{' '}
                  {state.progress.goalDays === 1 ? 'dia' : 'dias'}
                </span>
              </p>
              <Progress value={state.progress.percent} className="mt-2 h-1.5" />
              {edition.phase === 'ativo' && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {state.progress.studiedToday
                    ? `Hoje já marcou: ${state.progress.minutesToday} de ${goalChoice} minutos da meta.`
                    : `Hoje ainda não marcou. Meta do dia: ${goalChoice} minutos de estudo.`}
                </p>
              )}
            </div>
          ) : (
            edition.phase !== 'encerrado' && (
              <p className="text-sm text-muted-foreground">
                {JANUARY_CHALLENGE_DAYS} dias seguidos de estudo em janeiro, com meta diária
                escolhida por você. Conta o estudo real que você já faz no app — exercícios,
                leitura e XP — sem tarefa extra inventada.
              </p>
            )
          )}

          {edition.joinOpen && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground" id="desafio-meta-label">
                Meta diária:
              </span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="desafio-meta-label">
                {DAILY_GOAL_OPTIONS.map((minutes) => (
                  <Button
                    key={minutes}
                    size="sm"
                    variant={goalChoice === minutes ? 'default' : 'outline'}
                    className="h-7 px-2 text-xs"
                    aria-pressed={goalChoice === minutes}
                    disabled={busy}
                    onClick={() => void chooseGoal(minutes)}
                  >
                    {minutes} min
                  </Button>
                ))}
              </div>
              {!joined && (
                <Button size="sm" className="h-8" disabled={busy} onClick={() => void join()}>
                  {busy ? <Loader2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                  Entrar no desafio
                </Button>
              )}
              {joined && !confirmLeave && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs text-muted-foreground"
                  disabled={busy}
                  onClick={() => setConfirmLeave(true)}
                >
                  Sair do desafio
                </Button>
              )}
              {joined && confirmLeave && (
                <>
                  <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => void leave()}>
                    Confirmar saída
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    disabled={busy}
                    onClick={() => setConfirmLeave(false)}
                  >
                    Ficar
                  </Button>
                </>
              )}
            </div>
          )}

          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <Trophy aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              {edition.phase === 'encerrado' ? 'Resultado da edição' : 'Quem já entrou'}
              {state.ranking.length > 0 && (
                <span className="font-normal text-muted-foreground">
                  · {state.ranking.length}{' '}
                  {state.ranking.length === 1 ? 'participante' : 'participantes'}
                </span>
              )}
            </h3>
            {state.ranking.length === 0 ? (
              <p className="mt-1.5 text-sm text-muted-foreground">
                {edition.phase === 'encerrado'
                  ? 'Ninguém participou desta edição.'
                  : 'Ninguém entrou ainda. Seja a primeira pessoa e abra o ranking.'}
              </p>
            ) : (
              <ol className="mt-2 space-y-1.5">
                {state.ranking.map((entry, index) => {
                  const mine = entry.user_id === user.id;
                  return (
                    <li
                      key={entry.user_id}
                      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm ${
                        mine ? 'border-primary/40 bg-primary/5' : 'border-border'
                      }`}
                    >
                      <span className="w-7 shrink-0 text-xs font-semibold text-muted-foreground">
                        {index + 1}º
                      </span>
                      <span className="min-w-[7rem] flex-1 break-words">
                        {entry.full_name}
                        {mine && <span className="text-muted-foreground"> (você)</span>}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {entry.days_studied} {entry.days_studied === 1 ? 'dia' : 'dias'}
                      </span>
                      <span className="shrink-0 font-semibold">{entry.xp} XP</span>
                    </li>
                  );
                })}
              </ol>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Ranking só de quem entrou, com dias e XP reais de{' '}
              {formatDay(edition.startIso)} a {formatDay(edition.endIso)}.
              {pushOn === true &&
                ' Os lembretes push que você ativou no sininho continuam valendo neste aparelho.'}
              {pushOn === false &&
                edition.phase !== 'encerrado' &&
                ' Quer lembrete no celular? Ative no sininho de notificações — aqui nada é ligado sozinho.'}
            </p>
            {variant === 'comunidade' && ella && edition.phase !== 'encerrado' && !joined && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => navigateWithViewTransition(navigate, '/dashboard#desafio-janeiro')}
              >
                Ver o desafio no painel
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
