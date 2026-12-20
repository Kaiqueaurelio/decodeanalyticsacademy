-- Liga da semana (gamificação, 20/12/2026)
--
-- Como o XP é concedido hoje: todos os caminhos do app chamam a RPC
-- increment_xp (exercícios, simulado, revisão, pomodoro, plano de
-- estudos, badge). A migration 20260920014000 já fazia increment_xp
-- registrar cada concessão em xp_award_events com data (teto diário).
-- Esta migration é idempotente e segura para rodar no SQL Editor:
--   1. garante a tabela de eventos datados (cria se ainda não existir);
--   2. recria increment_xp com a MESMA semântica atual (mesma trava de
--      dono, mesmo teto diário, mesmo nível), só passando a datar o
--      evento em America/Sao_Paulo em vez do current_date do servidor;
--   3. registra o instante de ativação da liga (uma única vez): a liga
--      conta só XP ganho a partir da ativação, então a primeira semana
--      é parcial — a tela avisa isso;
--   4. cria get_weekly_leaderboard somando segunda a domingo
--      (America/Sao_Paulo), expondo só nome + XP da semana, o mesmo
--      nível de exposição do ranking público existente.
-- Nada é apagado, nenhum comportamento existente muda: user_xp, nível,
-- teto diário e ranking total continuam exatamente como estão.

create table if not exists public.xp_award_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  awarded_on date not null default current_date,
  amount integer not null check (amount > 0 and amount <= 100),
  created_at timestamptz not null default now()
);
create index if not exists idx_xp_award_events_user_date
  on public.xp_award_events(user_id, awarded_on);
alter table public.xp_award_events enable row level security;
revoke all on table public.xp_award_events from anon;
revoke all on table public.xp_award_events from authenticated;
drop policy if exists "Users can view own XP award events" on public.xp_award_events;
create policy "Users can view own XP award events"
on public.xp_award_events for select to authenticated
using (auth.uid() = user_id);

-- Instante de ativação da liga: gravado uma única vez; rodar esta
-- migration de novo não reinicia a contagem.
create table if not exists public.league_activation (
  id integer primary key check (id = 1),
  activated_at timestamptz not null default now()
);
alter table public.league_activation enable row level security;
revoke all on table public.league_activation from anon;
revoke all on table public.league_activation from authenticated;
insert into public.league_activation (id) values (1)
on conflict (id) do nothing;

create or replace function public.increment_xp(_user_id uuid, _amount integer)
returns void language plpgsql security definer
set search_path to 'public'
as $function$
declare
  daily_total integer;
  daily_cap constant integer := 1000;
  award_day date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null or _user_id is null or _user_id <> auth.uid() then
    raise exception 'Cannot modify other users XP' using errcode='42501';
  end if;
  if _amount is null or _amount <= 0 or _amount > 100 then
    raise exception 'Invalid XP amount: must be between 1 and 100' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_user_id::text || ':xp:' || award_day::text, 0));
  select coalesce(sum(amount),0)::int into daily_total
  from public.xp_award_events
  where user_id = _user_id and awarded_on = award_day;
  if daily_total + _amount > daily_cap then
    raise exception 'Daily XP award limit reached' using errcode='22023';
  end if;
  insert into public.xp_award_events(user_id, awarded_on, amount)
  values (_user_id, award_day, _amount);
  insert into public.user_xp (user_id, xp_points, level)
  values (_user_id, _amount, greatest(1, floor(_amount / 100)::integer + 1))
  on conflict (user_id) do update
  set xp_points = user_xp.xp_points + _amount,
      level = greatest(1, floor((user_xp.xp_points + _amount) / 100)::integer + 1),
      updated_at = now();
end;
$function$;

revoke execute on function public.increment_xp(uuid, integer) from public, anon;
grant execute on function public.increment_xp(uuid, integer) to authenticated;

create or replace function public.get_weekly_leaderboard(_limit integer default 50)
returns table (
  user_id uuid,
  full_name text,
  weekly_xp integer,
  week_start date,
  week_end date
)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select
      date_trunc('week', now() at time zone 'America/Sao_Paulo')::date as start_day
  ),
  activation as (
    select activated_at from public.league_activation where id = 1
  )
  select
    e.user_id,
    coalesce(nullif(p.full_name, ''), 'Aluno') as full_name,
    sum(e.amount)::integer as weekly_xp,
    b.start_day as week_start,
    (b.start_day + 6) as week_end
  from public.xp_award_events e
  cross join bounds b
  cross join activation a
  left join public.profiles p on p.user_id = e.user_id
  where e.awarded_on >= b.start_day
    and e.awarded_on < b.start_day + 7
    and e.created_at >= a.activated_at
  group by e.user_id, p.full_name, b.start_day
  order by weekly_xp desc, e.user_id
  limit least(greatest(coalesce(_limit, 50), 1), 200);
$$;

revoke all on function public.get_weekly_leaderboard(integer) from public, anon;
grant execute on function public.get_weekly_leaderboard(integer) to authenticated;
