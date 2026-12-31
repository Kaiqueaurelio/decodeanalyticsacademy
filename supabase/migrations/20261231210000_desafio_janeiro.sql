-- Desafio de janeiro — 21 dias de estudo (Ano Novo, 31/12/2026)
--
-- Participação real: o aluno entra no desafio e a linha fica gravada
-- em challenge_participants (uma por aluno/edição), com a meta diária
-- escolhida por ele (10/20/30/45 minutos, padrão 20 — as mesmas
-- opções da meta diária do Ritmo de estudo). Ninguém é inscrito
-- automaticamente e ninguém entra em nome de outro aluno.
--
-- Janela da edição (America/Sao_Paulo): inscrições em dezembro para
-- janeiro do ano seguinte; desafio ativo de 1 a 21 de janeiro. A
-- policy de insert só aceita a edição vigente — fora da janela, o
-- banco recusa inscrição nova (a tela mostra encerrado/próxima
-- edição). Sair do desafio é delete da própria linha, a qualquer
-- momento.
--
-- Ranking: RPC SECURITY DEFINER no mesmo padrão da liga da semana,
-- expondo só nome + dias de estudo + XP + minutos + exercícios dos
-- PARTICIPANTES da edição, contados de dados reais já existentes
-- (study_history e xp_award_events) dentro da janela de 1 a 21 de
-- janeiro. Quem não entrou não aparece; nenhum aluno é inventado.
--
-- Idempotente: pode rodar de novo sem apagar participação nenhuma.

create table if not exists public.challenge_participants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  edition text not null check (edition ~ '^janeiro-[0-9]{4}$'),
  daily_goal_minutes integer not null default 20
    check (daily_goal_minutes in (10, 20, 30, 45)),
  joined_at timestamptz not null default now(),
  unique (user_id, edition)
);
create index if not exists idx_challenge_participants_edition
  on public.challenge_participants(edition);

alter table public.challenge_participants enable row level security;
revoke all on table public.challenge_participants from anon;
grant select, insert, update, delete on table public.challenge_participants to authenticated;

drop policy if exists "Aluno ve a propria participacao no desafio" on public.challenge_participants;
create policy "Aluno ve a propria participacao no desafio"
on public.challenge_participants for select to authenticated
using ((select auth.uid()) = user_id);

-- Inscrição só na edição vigente: em dezembro vale janeiro do ano
-- seguinte; de 1 a 21 de janeiro vale a edição do ano corrente.
drop policy if exists "Aluno entra no desafio vigente" on public.challenge_participants;
create policy "Aluno entra no desafio vigente"
on public.challenge_participants for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and edition = (
    select case
      when extract(month from sp.today) = 12
        then 'janeiro-' || (extract(year from sp.today)::integer + 1)::text
      when extract(month from sp.today) = 1
        and extract(day from sp.today) <= 21
        then 'janeiro-' || extract(year from sp.today)::integer::text
      else 'sem-edicao-aberta'
    end
    from (select (now() at time zone 'America/Sao_Paulo')::date as today) sp
  )
);

drop policy if exists "Aluno ajusta a meta do desafio" on public.challenge_participants;
create policy "Aluno ajusta a meta do desafio"
on public.challenge_participants for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Aluno sai do desafio" on public.challenge_participants;
create policy "Aluno sai do desafio"
on public.challenge_participants for delete to authenticated
using ((select auth.uid()) = user_id);

create or replace function public.get_challenge_ranking(
  _edition text,
  _limit integer default 50
)
returns table (
  user_id uuid,
  full_name text,
  days_studied integer,
  xp integer,
  minutes integer,
  exercises integer
)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select
      make_date(substring(_edition from '[0-9]{4}')::integer, 1, 1) as start_day,
      make_date(substring(_edition from '[0-9]{4}')::integer, 1, 21) as end_day
    where _edition ~ '^janeiro-[0-9]{4}$'
  )
  select
    p.user_id,
    coalesce(nullif(pr.full_name, ''), 'Aluno') as full_name,
    coalesce(s.days_studied, 0)::integer as days_studied,
    coalesce(x.xp, 0)::integer as xp,
    coalesce(s.minutes, 0)::integer as minutes,
    coalesce(s.exercises, 0)::integer as exercises
  from public.challenge_participants p
  cross join bounds b
  left join public.profiles pr on pr.user_id = p.user_id
  left join lateral (
    select
      count(distinct h.date) filter (
        where coalesce(h.time_spent_minutes, 0) > 0
           or coalesce(h.exercises_completed, 0) > 0
           or coalesce(h.chapters_completed, 0) > 0
           or coalesce(h.xp_gained, 0) > 0
      ) as days_studied,
      coalesce(sum(h.time_spent_minutes), 0) as minutes,
      coalesce(sum(h.exercises_completed), 0) as exercises
    from public.study_history h
    where h.user_id = p.user_id
      and h.date >= b.start_day
      and h.date <= b.end_day
  ) s on true
  left join lateral (
    select coalesce(sum(e.amount), 0) as xp
    from public.xp_award_events e
    where e.user_id = p.user_id
      and e.awarded_on >= b.start_day
      and e.awarded_on <= b.end_day
  ) x on true
  where p.edition = _edition
  order by days_studied desc, xp desc, minutes desc, full_name
  limit least(greatest(coalesce(_limit, 50), 1), 200);
$$;

revoke all on function public.get_challenge_ranking(text, integer) from public, anon;
grant execute on function public.get_challenge_ranking(text, integer) to authenticated;
