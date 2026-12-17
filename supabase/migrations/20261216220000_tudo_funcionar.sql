-- Tudo funcionar (16/12/2026): canais reais da comunidade, feeds mortos
-- desativados (historico preservado) e RPC de exclusao da propria conta.

insert into public.community_channels (name, slug, description, icon, is_general, sort_order) values
  ('Mural Geral', 'geral', 'Avisos e conversa geral da turma', '📣', true, 0),
  ('Dúvidas Gerais', 'duvidas', 'Tire dúvidas com a turma', '❓', false, 1),
  ('Provas & Trabalhos', 'provas', 'Provas, trabalhos e prazos', '📝', false, 2),
  ('Programação', 'programacao', 'Código, projetos e carreira dev', '💻', false, 3),
  ('Inteligência Artificial', 'ia', 'IA, dados e automação', '🤖', false, 4),
  ('Redes & Sistemas', 'redes', 'Redes, sistemas operacionais e infra', '🌐', false, 5),
  ('Off-topic', 'off-topic', 'Assuntos livres da turma', '☕', false, 6)
on conflict (slug) do nothing;

-- Feeds conferidos mortos em 16/12/2026 (404/503, sem substituta oficial):
update public.rss_feeds set enabled = false
 where url in (
   'https://openrss.org/https://olhardigital.com.br',
   'https://www.oficinadanet.com.br/rss',
   'https://novidades.ia.br/feed/',
   'https://www.vivaolinux.com.br/backend.php'
 );
update public.rss_feeds set url = 'https://www.tudocelular.com/feed/'
 where url = 'https://www.tudocelular.com/feed';

-- Exclusao da propria conta: alvo e sempre auth.uid(), impossivel apagar
-- outro usuario. Bloqueia o unico admin. Nao apaga auth.users (a Edge
-- Function faz isso por ultimo, uma unica vez).
create or replace function public.delete_own_account()
returns void language plpgsql security definer
set search_path = public
set row_security = off
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin_count integer;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('decode_admin_role_guard', 0));
  if public.has_role(v_uid, 'admin'::public.app_role) then
    select count(*) into v_admin_count from public.user_roles where role = 'admin'::public.app_role;
    if v_admin_count <= 1 then
      raise exception 'cannot delete the last administrator' using errcode = 'P0001';
    end if;
  end if;
  delete from public.community_post_likes where user_id = v_uid;
  delete from public.community_replies where user_id = v_uid;
  delete from public.community_posts where user_id = v_uid;
  delete from public.testimonials where user_id = v_uid;
  delete from public.user_roles where user_id = v_uid;
  delete from public.profiles where user_id = v_uid;
end;
$function$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
