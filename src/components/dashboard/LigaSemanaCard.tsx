import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { Trophy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { leagueDivision, leaguePosition, weekBoundsIso } from '@/lib/gamificacao';

type LeagueEntry = { user_id: string; full_name: string; weekly_xp: number };
type LeagueState =
  | { status: 'loading' }
  | { status: 'pending' }
  | { status: 'ready'; entries: LeagueEntry[] };

function formatDay(iso: string) {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
}

/**
 * Liga da semana: XP real ganho de segunda a domingo (America/Sao_Paulo),
 * com divisões por faixa de XP. Conta a partir da ativação no servidor;
 * enquanto a migration não é aplicada, mostra estado honesto de ativação
 * pendente — sem quebrar o Dashboard e sem inventar participantes.
 * O ranking total (Ranking Global) continua intacto.
 */
export function LigaSemanaCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<LeagueState>({ status: 'loading' });
  const bounds = weekBoundsIso();

  const firstLoadRef = useRef(true);
  const loadLeague = useCallback(async () => {
    if (!user) return;
    try {
      // RPC nova (migration da liga): ainda não está nos tipos gerados.
      const { data, error } = await (supabase as any)
        .rpc('get_weekly_leaderboard', { _limit: 50 });
      if (error || !Array.isArray(data)) {
        if (firstLoadRef.current) setState({ status: 'pending' });
        return;
      }
      firstLoadRef.current = false;
      setState({
        status: 'ready',
        entries: (data as LeagueEntry[]).map((e) => ({
          user_id: e.user_id,
          full_name: e.full_name || 'Aluno',
          weekly_xp: Number(e.weekly_xp) || 0,
        })),
      });
    } catch {
      if (firstLoadRef.current) setState({ status: 'pending' });
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void loadLeague();
    // Tempo real sem expor dado novo: o servidor só avisa "a liga mudou"
    // (broadcast sem nome/XP) e a tela relê a mesma RPC de sempre. Sem a
    // migration, o fallback de foco/volta/online e o intervalo seguram.
    const channel = supabase
      .channel('league-updates')
      .on('broadcast', { event: 'xp' }, () => { void loadLeague(); })
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadLeague();
    };
    const interval = window.setInterval(() => { void loadLeague(); }, 60_000);
    window.addEventListener('focus', loadLeague);
    window.addEventListener('online', loadLeague);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(interval);
      window.removeEventListener('focus', loadLeague);
      window.removeEventListener('online', loadLeague);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, loadLeague]);

  const myEntry = state.status === 'ready' ? state.entries.find((e) => e.user_id === user?.id) : undefined;
  const myXp = myEntry?.weekly_xp ?? 0;
  const myPosition = state.status === 'ready' && user ? leaguePosition(state.entries, user.id) : null;
  const division = leagueDivision(myXp);
  const divisionProgress = division.next
    ? Math.min(100, Math.round((myXp / division.next.minXp) * 100))
    : 100;

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Liga da semana">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Trophy className="h-4 w-4 text-primary" /> Liga da semana
        </h2>
        <span className="text-xs text-muted-foreground">
          segunda {formatDay(bounds.start)} a domingo {formatDay(bounds.end)}
        </span>
      </div>

      {state.status === 'loading' && (
        <p className="mt-3 text-sm text-muted-foreground" role="status" aria-live="polite">Carregando a liga…</p>
      )}

      {state.status === 'pending' && (
        <div className="mt-3">
          <p className="text-sm text-muted-foreground">
            A liga está sendo ativada no servidor. Assim que ativar, ela conta o XP que você
            ganhar de segunda a domingo — a primeira semana pode ser parcial. Seu XP total
            continua valendo no Ranking Global.
          </p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => navigateWithViewTransition(navigate, '/exercicios')}>
            Fazer exercícios
          </Button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="mt-3">
          <p className="text-sm">
            {myPosition ? (
              <>
                Você está em <strong>{myPosition}º</strong> com <strong>{myXp} XP</strong> esta semana
                {division.current ? <> · divisão <strong>{division.current.name}</strong></> : null}
              </>
            ) : (
              <>Você ainda não pontuou esta semana. Um exercício já te coloca na liga.</>
            )}
          </p>
          {division.next && (
            <div className="mt-2">
              <p className="text-xs text-muted-foreground">
                Faltam {division.xpToNext} XP pra divisão {division.next.name}
              </p>
              <Progress value={divisionProgress} className="mt-1.5 h-1.5" />
            </div>
          )}

          {state.entries.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Ninguém pontuou ainda esta semana. Faça um exercício e abra a liga.
            </p>
          ) : (
            <ol className="mt-3 space-y-1.5">
              {state.entries.slice(0, 10).map((entry, index) => {
                const mine = entry.user_id === user?.id;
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
                    <span className="min-w-0 flex-1 truncate">
                      {entry.full_name}
                      {mine && <span className="text-muted-foreground"> (você)</span>}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {leagueDivision(entry.weekly_xp).current?.name ?? ''}
                    </span>
                    <span className="shrink-0 font-semibold">{entry.weekly_xp} XP</span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            A liga conta o XP ganho na semana e renova toda segunda. Divisão sobe pelo seu
            esforço, não pela posição.
          </p>
        </div>
      )}
    </section>
  );
}
