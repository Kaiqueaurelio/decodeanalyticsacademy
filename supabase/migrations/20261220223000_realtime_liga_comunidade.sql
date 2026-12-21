-- Modernização 20/12/2026 — tempo real onde importa.
--
-- 1) Comunidade: curtidas entram na publicação realtime (posts e respostas
--    já estavam). A RLS existente continua valendo: ninguém passa a ver
--    dado que já não via.
-- 2) Liga da semana: xp_award_events tem RLS de "só os meus eventos", então
--    postgres_changes não mostraria o XP dos colegas. Em vez de afrouxar a
--    RLS, um trigger manda broadcast vazio ("a liga mudou", sem nome, sem
--    XP, sem user_id) e cada tela relê a RPC get_weekly_leaderboard, que já
--    expõe só nome + XP da semana.
--
-- Sem esta migration, o app continua funcionando pelo fallback de
-- foco/volta para a aba/online e intervalo de 60s na liga.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'community_post_likes'
  ) then
    alter publication supabase_realtime add table public.community_post_likes;
  end if;
end
$$;

create or replace function public.broadcast_league_update()
returns trigger
language plpgsql
security definer
set search_path = public, realtime
as $$
begin
  perform realtime.send(
    jsonb_build_object('changed_at', now()),
    'xp',
    'league-updates',
    false
  );
  return new;
exception
  when others then
    -- Broadcast é enfeite de tempo real: nunca pode derrubar o ganho de XP.
    return new;
end;
$$;

drop trigger if exists xp_award_events_broadcast_league on public.xp_award_events;
create trigger xp_award_events_broadcast_league
  after insert on public.xp_award_events
  for each row
  execute function public.broadcast_league_update();
