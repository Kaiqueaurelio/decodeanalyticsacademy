-- Denúncia real de publicações da Comunidade (21/12/2026).
--
-- Antes, "Denunciar" na Comunidade só mostrava o toast "Denúncia enviada
-- à moderação" sem gravar nada. Esta migration cria a tabela que faltava:
-- o aluno autenticado grava a própria denúncia (uma por publicação), e
-- somente a Administração lê e atualiza o status. Sem acesso anon.
-- Idempotente: pode ser reaplicada sem duplicar tabela, índice ou policy.

create table if not exists public.community_post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  reporter_id uuid not null,
  reason text check (
    reason is null or char_length(trim(reason)) between 1 and 500
  ),
  status text not null default 'pending'
    check (status in ('pending', 'reviewed', 'dismissed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.community_post_reports is
  'Denúncias de publicações da Comunidade: aluno insere a própria; só a Administração lê e atualiza o status.';

-- Uma denúncia por aluno em cada publicação: denunciar de novo não duplica
-- (a tela trata o conflito como "você já denunciou").
create unique index if not exists community_post_reports_post_reporter_uidx
  on public.community_post_reports (post_id, reporter_id);

create index if not exists community_post_reports_status_created_idx
  on public.community_post_reports (status, created_at desc);

alter table public.community_post_reports enable row level security;

-- Sem acesso anon nem público: só authenticated, e ainda assim preso às
-- policies abaixo. DELETE não é concedido a ninguém no cliente.
revoke all on table public.community_post_reports from public, anon;
grant select, insert, update on table public.community_post_reports to authenticated;
grant select, insert, update, delete on table public.community_post_reports to service_role;

-- Aluno autenticado insere somente a própria denúncia, sempre pendente e
-- sem campos de revisão (não dá para nascer "revisada" nem em nome de outro).
drop policy if exists "Users can report community posts" on public.community_post_reports;
create policy "Users can report community posts"
  on public.community_post_reports
  for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
  );

-- Leitura e atualização somente da Administração (mesmo padrão has_role
-- das demais tabelas da Comunidade).
drop policy if exists "Admins can view community post reports" on public.community_post_reports;
create policy "Admins can view community post reports"
  on public.community_post_reports
  for select
  to authenticated
  using (has_role(auth.uid(), 'admin'));

drop policy if exists "Admins can update community post reports" on public.community_post_reports;
create policy "Admins can update community post reports"
  on public.community_post_reports
  for update
  to authenticated
  using (has_role(auth.uid(), 'admin'))
  with check (has_role(auth.uid(), 'admin'));
