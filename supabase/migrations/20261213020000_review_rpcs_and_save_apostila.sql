-- Revisão de apostilas + save_apostila (idempotente)
-- Produção já tem apostila_reviewers/apostila_reviews/student_access/is_reviewer
-- (criados manualmente em 13/12/2026); faltavam as RPCs da fila de revisão,
-- o que fazia /revisao responder "fila não pôde ser consultada".
-- Revisores vivem em public.apostila_reviewers (nunca em app_role) e são
-- distintos de admins: is_reviewer() só olha a tabela; as RPCs aceitam
-- admin OU revisor explicitamente.
-- save_apostila/save_apostila_page ganham DEFAULT nos parâmetros opcionais:
-- o frontend omite chaves undefined (semester/course/saved_date) e, sem
-- default, o PostgREST não casava a assinatura (PGRST202 nos logs).

begin;

alter table public.apostilas add column if not exists content_revision bigint not null default 0;
alter table public.apostila_pages add column if not exists content_revision bigint not null default 0;

create or replace function public.bump_apostila_revision_on_direct_update()
returns trigger language plpgsql set search_path = public, pg_catalog as $$
begin
  if tg_table_name = 'apostilas' then
    if new.content is distinct from old.content or new.title is distinct from old.title
       or new.category is distinct from old.category or new.semester is distinct from old.semester
       or new.course is distinct from old.course or new.saved_date is distinct from old.saved_date then
      if new.content_revision = old.content_revision then
        new.content_revision := old.content_revision + 1;
      end if;
    end if;
  elsif tg_table_name = 'apostila_pages' then
    if new.content is distinct from old.content or new.title is distinct from old.title
       or new.saved_date is distinct from old.saved_date then
      if new.content_revision = old.content_revision then
        new.content_revision := old.content_revision + 1;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_apostila_content_revision on public.apostilas;
create trigger trg_apostila_content_revision before update on public.apostilas
  for each row execute function public.bump_apostila_revision_on_direct_update();
drop trigger if exists trg_apostila_page_content_revision on public.apostila_pages;
create trigger trg_apostila_page_content_revision before update on public.apostila_pages
  for each row execute function public.bump_apostila_revision_on_direct_update();

create or replace function public.save_apostila(
  _apostila_id uuid, _expected_revision bigint, _title text, _category text,
  _content text, _published boolean, _semester integer default null,
  _course text[] default null, _saved_date date default null
) returns public.apostilas
language plpgsql security invoker set search_path = public, pg_catalog as $$
declare saved public.apostilas;
begin
  if auth.uid() is null then raise exception using errcode='42501', message='Authentication required'; end if;
  if not public.has_role((select auth.uid()), 'admin') then
    raise exception using errcode='42501', message='Admin role required';
  end if;
  perform set_config('app.allow_content_wipe','on',true);
  update public.apostilas
  set title=coalesce(_title,title), category=coalesce(_category,category),
      content=coalesce(_content,content), published=coalesce(_published,published),
      status=case when length(trim(coalesce(_content,'')))>0 then 'liberada' else status end,
      semester=_semester, course=_course,
      saved_date=coalesce(_saved_date,saved_date), updated_at=now(),
      content_revision=content_revision+1
  where id=_apostila_id and content_revision=_expected_revision
  returning * into saved;
  if not found then
    raise exception using errcode='40001', message='Apostila was modified by another save. Reload before saving again.';
  end if;
  return saved;
end;
$$;

create or replace function public.save_apostila_page(
  _page_id uuid, _apostila_id uuid, _expected_revision bigint,
  _title text, _content text, _saved_date date default null
) returns public.apostila_pages
language plpgsql security invoker set search_path = public, pg_catalog as $$
declare saved public.apostila_pages;
begin
  if auth.uid() is null then raise exception using errcode='42501', message='Authentication required'; end if;
  if not public.has_role((select auth.uid()), 'admin') then
    raise exception using errcode='42501', message='Admin role required';
  end if;
  perform set_config('app.allow_content_wipe','on',true);
  update public.apostila_pages
  set title=coalesce(_title,title), content=coalesce(_content,content),
      saved_date=coalesce(_saved_date,saved_date), updated_at=now(),
      content_revision=content_revision+1
  where id=_page_id and apostila_id=_apostila_id and content_revision=_expected_revision
  returning * into saved;
  if not found then
    raise exception using errcode='40001', message='Apostila page was modified by another save. Reload before saving again.';
  end if;
  if length(trim(coalesce(_content,'')))>0 then
    update public.apostilas set published=true, status='liberada', updated_at=now()
    where id=_apostila_id;
  end if;
  return saved;
end;
$$;

revoke execute on function public.save_apostila(uuid,bigint,text,text,text,boolean,integer,text[],date) from public, anon;
revoke execute on function public.save_apostila_page(uuid,uuid,bigint,text,text,date) from public, anon;
grant execute on function public.save_apostila(uuid,bigint,text,text,text,boolean,integer,text[],date) to authenticated;
grant execute on function public.save_apostila_page(uuid,uuid,bigint,text,text,date) to authenticated;

CREATE TABLE IF NOT EXISTS public.apostila_reviewers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.apostila_reviewers TO authenticated;
GRANT ALL ON public.apostila_reviewers TO service_role;
ALTER TABLE public.apostila_reviewers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reviewer sees self, admin sees all" ON public.apostila_reviewers;
CREATE POLICY "Reviewer sees self, admin sees all" ON public.apostila_reviewers FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.apostila_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apostila_id uuid NOT NULL REFERENCES public.apostilas(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL,
  verdict text NOT NULL CHECK (verdict IN ('approved','changes_requested','corrected')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.apostila_reviews TO authenticated;
GRANT ALL ON public.apostila_reviews TO service_role;
ALTER TABLE public.apostila_reviews ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_reviewer(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
  SELECT EXISTS (SELECT 1 FROM public.apostila_reviewers WHERE user_id=_user_id)
$$;

DROP POLICY IF EXISTS "Reviewers read reviews" ON public.apostila_reviews;
CREATE POLICY "Reviewers read reviews" ON public.apostila_reviews FOR SELECT TO authenticated
  USING (public.is_reviewer(auth.uid()));

CREATE OR REPLACE FUNCTION public.get_review_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.is_reviewer(auth.uid())) THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(row_to_json(q) ORDER BY q.category NULLS LAST, q.title) FROM (
    SELECT a.id, a.title, COALESCE(a.category,'Sem disciplina') AS category, a.semester, a.status::text AS status, a.published,
      a.updated_at, length(COALESCE(a.content,'')) AS content_length,
      (SELECT count(*) FROM public.apostila_pages p WHERE p.apostila_id=a.id) AS page_count,
      (SELECT jsonb_agg(jsonb_build_object('verdict',r.verdict,'notes',r.notes,'created_at',r.created_at,
          'reviewer', COALESCE((SELECT full_name FROM public.profiles pr WHERE pr.user_id=r.reviewer_id),'Revisor')) ORDER BY r.created_at DESC)
       FROM public.apostila_reviews r WHERE r.apostila_id=a.id) AS reviews
    FROM public.apostilas a
    WHERE a.published = false OR a.status <> 'liberada'
  ) q), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.get_review_apostila(_apostila_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.is_reviewer(auth.uid())) THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN (SELECT jsonb_build_object('id',a.id,'title',a.title,'category',a.category,'content',a.content,'published',a.published,'status',a.status::text,
    'pages',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'content',p.content) ORDER BY p.position) FROM public.apostila_pages p WHERE p.apostila_id=a.id),'[]'::jsonb))
    FROM public.apostilas a WHERE a.id=_apostila_id);
END $$;

CREATE OR REPLACE FUNCTION public.submit_apostila_review(_apostila_id uuid, _verdict text, _notes text DEFAULT NULL, _content text DEFAULT NULL, _page_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _pub boolean;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin') OR public.is_reviewer(auth.uid())) THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF _verdict NOT IN ('approved','changes_requested','corrected') THEN RAISE EXCEPTION 'invalid verdict'; END IF;
  IF length(COALESCE(_notes,'')) > 4000 THEN RAISE EXCEPTION 'notes too long'; END IF;
  SELECT published INTO _pub FROM public.apostilas WHERE id=_apostila_id;
  IF _content IS NOT NULL THEN
    IF _pub AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Apostila já liberada: só o admin pode editar'; END IF;
    IF _page_id IS NOT NULL THEN
      UPDATE public.apostila_pages SET content=_content, updated_at=now() WHERE id=_page_id AND apostila_id=_apostila_id;
    ELSE
      UPDATE public.apostilas SET content=_content, updated_at=now() WHERE id=_apostila_id;
    END IF;
  END IF;
  INSERT INTO public.apostila_reviews (apostila_id, reviewer_id, verdict, notes) VALUES (_apostila_id, auth.uid(), _verdict, _notes);
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION public.admin_release_apostila(_apostila_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.apostilas SET published=true, status='liberada', updated_at=now() WHERE id=_apostila_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_reviewer(_email text, _enabled boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _uid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT user_id INTO _uid FROM public.profiles WHERE lower(email)=lower(trim(_email)) OR upper(ra)=upper(trim(_email)) LIMIT 1;
  IF _uid IS NULL THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  IF _enabled THEN INSERT INTO public.apostila_reviewers(user_id, added_by) VALUES (_uid, auth.uid()) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.apostila_reviewers WHERE user_id=_uid; END IF;
  RETURN jsonb_build_object('user_id',_uid);
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_reviewers() RETURNS TABLE(user_id uuid, full_name text, email text, ra text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN QUERY SELECT r.user_id, p.full_name, p.email, p.ra, r.created_at FROM public.apostila_reviewers r JOIN public.profiles p ON p.user_id=r.user_id ORDER BY r.created_at DESC;
END $$;

DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.is_reviewer(uuid), public.get_review_queue(), public.get_review_apostila(uuid), public.submit_apostila_review(uuid,text,text,text,uuid), public.admin_release_apostila(uuid), public.admin_set_reviewer(text,boolean), public.admin_list_reviewers() FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.is_reviewer(uuid), public.get_review_queue(), public.get_review_apostila(uuid), public.submit_apostila_review(uuid,text,text,text,uuid), public.admin_release_apostila(uuid), public.admin_set_reviewer(text,boolean), public.admin_list_reviewers() TO authenticated;
-- ===== drizzle/migrations/0004_student_access.sql =====
CREATE TABLE IF NOT EXISTS public.student_access (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  semesters smallint[] NOT NULL DEFAULT '{}',
  subjects text[] NOT NULL DEFAULT '{}',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_access TO authenticated;
GRANT ALL ON public.student_access TO service_role;
ALTER TABLE public.student_access ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own access or admin" ON public.student_access;
CREATE POLICY "Own access or admin" ON public.student_access FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.admin_list_students() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'user_id',p.user_id,'full_name',p.full_name,'email',p.email,'ra',p.ra,'semester',p.semester,'is_blocked',p.is_blocked,
    'is_admin',public.has_role(p.user_id,'admin'),
    'last_sign_in_at',u.last_sign_in_at,'confirmed',u.email_confirmed_at IS NOT NULL,
    'semesters',COALESCE(sa.semesters,'{}'),'subjects',COALESCE(sa.subjects,'{}')) ORDER BY p.full_name NULLS LAST)
   FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.user_id LEFT JOIN public.student_access sa ON sa.user_id=p.user_id), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_student_access(_user_id uuid, _semesters smallint[], _subjects text[], _ra text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _r text := NULLIF(upper(trim(COALESCE(_ra,''))),'');
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(_semesters) s WHERE s < 1 OR s > 8) THEN RAISE EXCEPTION 'Semestre inválido'; END IF;
  IF _r IS NOT NULL THEN
    IF _r !~ '^[A-Z0-9]{4,12}$' THEN RAISE EXCEPTION 'RA inválido'; END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE upper(ra)=_r AND user_id<>_user_id) THEN RAISE EXCEPTION 'RA já usado por outro aluno'; END IF;
    UPDATE public.profiles SET ra=_r WHERE user_id=_user_id;
  END IF;
  UPDATE public.profiles SET semester = (SELECT min(s) FROM unnest(_semesters) s) WHERE user_id=_user_id AND cardinality(_semesters) > 0;
  INSERT INTO public.student_access(user_id, semesters, subjects, updated_by, updated_at)
  VALUES (_user_id, COALESCE(_semesters,'{}'), COALESCE(_subjects,'{}'), auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE SET semesters=EXCLUDED.semesters, subjects=EXCLUDED.subjects, updated_by=EXCLUDED.updated_by, updated_at=now();
END $$;

DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.admin_list_students(), public.admin_update_student_access(uuid,smallint[],text[],text) FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.admin_list_students(), public.admin_update_student_access(uuid,smallint[],text[],text) TO authenticated;

commit;
