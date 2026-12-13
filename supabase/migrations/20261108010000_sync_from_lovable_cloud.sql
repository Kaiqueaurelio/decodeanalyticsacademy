CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
-- Lovable sync (2026-11-08): changes that were applied only to the Lovable Cloud database.
-- Apply to the production project (wxkkpjpqyrygglbuogsd) with: supabase db push  (or paste in its SQL editor).

-- ===== drizzle/migrations/0000_migration.sql =====
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_notes TO authenticated;
GRANT ALL ON public.student_notes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.apostila_lesson_notes TO authenticated;
GRANT ALL ON public.apostila_lesson_notes TO service_role;
ALTER TABLE public.student_notes DROP CONSTRAINT IF EXISTS student_notes_chapter_id_fkey;
DROP POLICY IF EXISTS "Users can manage their own notes" ON public.student_notes;
DROP POLICY IF EXISTS "Users can manage their own notes" ON public.student_notes;
CREATE POLICY "Users can manage their own notes" ON public.student_notes FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
-- ===== drizzle/migrations/0001_migration.sql =====
-- Hardening: funções perigosas só pelo servidor
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.maximize_user_gamification(uuid) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.complete_semesters_upto_five(uuid) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.complete_semesters_six_to_eight(uuid) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.complete_fifth_semester_apostilas(uuid) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.force_complete_semesters_upto_five(uuid) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.get_email_for_ra(text) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.log_study_activity(uuid,integer,integer,integer,integer) FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.log_study_activity(uuid,integer,integer,integer,integer,integer) FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.delete_user_completely(uuid) FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.get_apostila_difficulty_heatmap() FROM PUBLIC, anon; EXCEPTION WHEN undefined_function THEN NULL; END $$;

-- Busca semântica (estava com SQL quebrado)
CREATE OR REPLACE FUNCTION public.match_semantic_content(query_embedding vector, match_threshold double precision, match_count integer)
RETURNS TABLE(id uuid, apostila_id uuid, title text, content text, similarity double precision, type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
  SELECT * FROM (
    SELECT a.id, a.id, a.title, COALESCE(a.content,''), 1 - (a.embedding <=> query_embedding), 'apostila'::text
    FROM public.apostilas a
    WHERE a.embedding IS NOT NULL AND public.can_view_apostila(a.id)
      AND 1 - (a.embedding <=> query_embedding) > match_threshold
    UNION ALL
    SELECT p.id, p.apostila_id, p.title, COALESCE(p.content,''), 1 - (p.embedding <=> query_embedding), 'page'::text
    FROM public.apostila_pages p
    WHERE p.embedding IS NOT NULL AND public.can_view_apostila(p.apostila_id)
      AND 1 - (p.embedding <=> query_embedding) > match_threshold
  ) t ORDER BY 5 DESC LIMIT LEAST(GREATEST(match_count,1),50);
$$;

-- Exercícios (admin)
CREATE OR REPLACE FUNCTION public.admin_create_exercise(_payload jsonb)
RETURNS public.exercises LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE r public.exercises;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  INSERT INTO public.exercises (apostila_id, question, options, correct_answer, explanation, type, min_chars, reference_answer, sort_order, question_type, expected_answer, allow_image_upload)
  VALUES ((_payload->>'apostila_id')::uuid, _payload->>'question', _payload->'options', COALESCE(_payload->>'correct_answer',''),
    _payload->>'explanation', _payload->>'type', NULLIF(_payload->>'min_chars','')::int, _payload->>'reference_answer',
    NULLIF(_payload->>'sort_order','')::int, _payload->>'question_type', _payload->'expected_answer',
    COALESCE((_payload->>'allow_image_upload')::boolean,false))
  RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_exercise(_exercise_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  DELETE FROM public.exercises WHERE id = _exercise_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_exercises_for_apostila(_apostila_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE n int;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  DELETE FROM public.exercises WHERE apostila_id = _apostila_id;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;

-- Rate limit de login (usado só pelo servidor)
CREATE OR REPLACE FUNCTION public.auth_rate_limit_check(_identifier text, _ip_address text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE r public.auth_attempts;
BEGIN
  SELECT * INTO r FROM public.auth_attempts WHERE identifier = _identifier ORDER BY last_attempt DESC NULLS LAST LIMIT 1;
  IF r.locked_until IS NOT NULL AND r.locked_until > now() THEN
    RETURN jsonb_build_object('allowed', false, 'retry_after_seconds', CEIL(EXTRACT(EPOCH FROM r.locked_until - now()))::int);
  END IF;
  RETURN jsonb_build_object('allowed', true);
END $$;

CREATE OR REPLACE FUNCTION public.auth_rate_limit_record(_identifier text, _ip_address text, _success boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE r public.auth_attempts;
BEGIN
  SELECT * INTO r FROM public.auth_attempts WHERE identifier = _identifier ORDER BY last_attempt DESC NULLS LAST LIMIT 1;
  IF _success THEN
    DELETE FROM public.auth_attempts WHERE identifier = _identifier; RETURN;
  END IF;
  IF r.id IS NULL OR r.last_attempt < now() - interval '15 minutes' THEN
    DELETE FROM public.auth_attempts WHERE identifier = _identifier;
    INSERT INTO public.auth_attempts (identifier, ip_address, attempts, last_attempt) VALUES (_identifier, _ip_address, 1, now());
  ELSE
    UPDATE public.auth_attempts SET attempts = COALESCE(attempts,0)+1, last_attempt = now(), ip_address = _ip_address,
      locked_until = CASE WHEN COALESCE(attempts,0)+1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
    WHERE id = r.id;
  END IF;
END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.auth_rate_limit_check(text,text) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN REVOKE EXECUTE ON FUNCTION public.auth_rate_limit_record(text,text,boolean) FROM PUBLIC, anon, authenticated; EXCEPTION WHEN undefined_function THEN NULL; END $$;

-- Simulado semanal
CREATE OR REPLACE FUNCTION public.get_simulado_answer_reveals(_simulado_id uuid)
RETURNS TABLE(id uuid, correct_answer text, explanation text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
  SELECT a.id, a.correct_answer, a.explanation FROM public.weekly_simulado_answers a
  WHERE a.simulado_id = _simulado_id AND a.user_id = auth.uid() AND a.selected_answer IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.finish_weekly_simulado(_simulado_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _total int; _correct int; _owner uuid;
BEGIN
  SELECT user_id INTO _owner FROM public.weekly_simulados WHERE id = _simulado_id;
  IF _owner IS NULL OR _owner <> auth.uid() THEN RAISE EXCEPTION 'Permission denied'; END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct) INTO _total, _correct FROM public.weekly_simulado_answers WHERE simulado_id = _simulado_id;
  UPDATE public.weekly_simulados SET status='finished', finished_at=now(), total_questions=_total, correct_count=_correct,
    score = CASE WHEN _total>0 THEN ROUND(_correct::numeric*100/_total,1) ELSE 0 END
  WHERE id = _simulado_id;
  RETURN jsonb_build_object('total',_total,'correct',_correct);
END $$;

-- Streak
CREATE OR REPLACE FUNCTION public.record_study_streak(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE r public.study_streaks; _today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; _cur int;
BEGIN
  IF _user_id IS NULL OR _user_id <> auth.uid() THEN RAISE EXCEPTION 'Permission denied'; END IF;
  SELECT * INTO r FROM public.study_streaks WHERE user_id = _user_id LIMIT 1;
  IF r.id IS NULL THEN
    INSERT INTO public.study_streaks (user_id, current_streak, longest_streak, last_study_date) VALUES (_user_id,1,1,_today) RETURNING * INTO r;
  ELSIF r.last_study_date IS DISTINCT FROM _today THEN
    _cur := CASE WHEN r.last_study_date = _today - 1 THEN COALESCE(r.current_streak,0)+1 ELSE 1 END;
    UPDATE public.study_streaks SET current_streak=_cur, longest_streak=GREATEST(COALESCE(longest_streak,0),_cur), last_study_date=_today, updated_at=now()
    WHERE id = r.id RETURNING * INTO r;
  END IF;
  RETURN jsonb_build_object('current_streak', r.current_streak, 'longest_streak', r.longest_streak, 'last_study_date', r.last_study_date);
END $$;

-- Vagas públicas (sem link de candidatura)
CREATE OR REPLACE FUNCTION public.get_public_jobs()
RETURNS TABLE(id uuid, title text, company_name text, company_logo_url text, description text, requirements text, location text, type job_type, salary_range text, is_active boolean, published_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
  SELECT id,title,company_name,company_logo_url,description,requirements,location,type,salary_range,is_active,published_at
  FROM public.jobs WHERE is_active = true ORDER BY published_at DESC NULLS LAST;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_jobs() TO anon, authenticated;

-- Relatório do aluno (admin)
CREATE OR REPLACE FUNCTION public.get_student_performance_report(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE base jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Permission denied: admin only'; END IF;
  base := public.get_student_detail(_user_id);
  RETURN base || jsonb_build_object(
    'xp', (SELECT to_jsonb(x) FROM public.user_xp x WHERE x.user_id=_user_id LIMIT 1),
    'streak', (SELECT to_jsonb(s) FROM public.study_streaks s WHERE s.user_id=_user_id LIMIT 1),
    'badges_count', (SELECT COUNT(*) FROM public.user_badges WHERE user_id=_user_id));
END $$;

-- Nova página de apostila
CREATE OR REPLACE FUNCTION public.create_apostila_page(_apostila_id uuid, _user_id uuid DEFAULT NULL)
RETURNS public.apostila_pages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE r public.apostila_pages; _pos int; _today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT COALESCE(MAX(position),-1)+1 INTO _pos FROM public.apostila_pages WHERE apostila_id=_apostila_id;
  INSERT INTO public.apostila_pages (apostila_id, title, content, position, created_by, saved_date)
  VALUES (_apostila_id, 'Nova Página — '||to_char(_today,'DD/MM/YYYY'), '', _pos, auth.uid(), _today)
  RETURNING * INTO r;
  RETURN r;
END $$;

-- Separar apostila por data
CREATE OR REPLACE FUNCTION public.separate_apostila_pages_by_date(_apostila_id uuid, _user_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _content text; _line text; _cur_title text; _cur_body text := ''; _cur_date date; _pos int;
  _ids uuid[] := '{}'; _dates text[] := '{}'; _m text[]; _new uuid;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT content INTO _content FROM public.apostilas WHERE id=_apostila_id;
  IF _content IS NULL OR length(trim(_content))=0 THEN
    RETURN jsonb_build_object('status','blocked','code','empty_content','message','A apostila não tem conteúdo para separar.');
  END IF;
  SELECT COALESCE(MAX(position),-1)+1 INTO _pos FROM public.apostila_pages WHERE apostila_id=_apostila_id;
  FOREACH _line IN ARRAY string_to_array(replace(_content, E'\r', ''), E'\n') || ARRAY['##END 01/01/1900'] LOOP
    _m := regexp_match(_line, '^\s*(?:#{1,6}\s+|aula\M|encontro\M|data\M|##END).*?(\d{1,2})/(\d{1,2})/(\d{4})', 'i');
    IF _m IS NOT NULL THEN
      IF _cur_title IS NOT NULL AND length(trim(_cur_body))>0 THEN
        INSERT INTO public.apostila_pages (apostila_id,title,content,position,created_by,saved_date)
        VALUES (_apostila_id,_cur_title,trim(_cur_body),_pos,auth.uid(),_cur_date) RETURNING id INTO _new;
        _ids := _ids || _new; _dates := _dates || to_char(_cur_date,'DD/MM/YYYY'); _pos := _pos+1;
      END IF;
      _cur_title := trim(regexp_replace(_line,'^\s*#{1,6}\s*',''));
      BEGIN _cur_date := make_date(_m[3]::int,_m[2]::int,_m[1]::int); EXCEPTION WHEN OTHERS THEN _cur_date := NULL; END;
      _cur_body := _line;
    ELSIF _cur_title IS NOT NULL THEN
      _cur_body := _cur_body || E'\n' || _line;
    END IF;
  END LOOP;
  IF array_length(_ids,1) IS NULL THEN
    RETURN jsonb_build_object('status','blocked','code','no_dates','message','Nenhum título com data encontrado.');
  END IF;
  RETURN jsonb_build_object('status','succeeded','apostila_id',_apostila_id,'section_count',array_length(_ids,1),
    'detected_dates',to_jsonb(_dates),'created_page_ids',to_jsonb(_ids),'reused_page_ids','[]'::jsonb);
END $$;

-- Validação cronológica (relatório leve)
CREATE OR REPLACE FUNCTION public.run_apostila_chronology_validation(_apostila_id uuid, _trigger_source text DEFAULT 'save')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _dups int;
BEGIN
  IF NOT public.can_view_apostila(_apostila_id) THEN RAISE EXCEPTION 'not authorized'; END IF;
  SELECT COUNT(*) - COUNT(DISTINCT saved_date) INTO _dups FROM public.apostila_pages WHERE apostila_id=_apostila_id AND saved_date IS NOT NULL;
  RETURN jsonb_build_object('run_id', gen_random_uuid(), 'apostila_id', _apostila_id, 'trigger_source', _trigger_source,
    'alert_count', 0, 'issue_count', GREATEST(_dups,0), 'issues', '[]'::jsonb, 'alerts', '[]'::jsonb);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_create_exercise(jsonb), public.admin_delete_exercise(uuid), public.admin_delete_exercises_for_apostila(uuid),
  public.finish_weekly_simulado(uuid), public.get_simulado_answer_reveals(uuid), public.record_study_streak(uuid),
  public.get_student_performance_report(uuid), public.create_apostila_page(uuid,uuid), public.separate_apostila_pages_by_date(uuid,uuid),
  public.run_apostila_chronology_validation(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_exercise(jsonb), public.admin_delete_exercise(uuid), public.admin_delete_exercises_for_apostila(uuid),
  public.finish_weekly_simulado(uuid), public.get_simulado_answer_reveals(uuid), public.record_study_streak(uuid),
  public.get_student_performance_report(uuid), public.create_apostila_page(uuid,uuid), public.separate_apostila_pages_by_date(uuid,uuid),
  public.run_apostila_chronology_validation(uuid,text) TO authenticated;
-- ===== drizzle/migrations/0002_migration.sql =====
DROP POLICY IF EXISTS "Users manage own simulado answers" ON public.weekly_simulado_answers;
REVOKE INSERT, UPDATE, DELETE ON public.weekly_simulado_answers FROM authenticated, anon;
REVOKE SELECT ON public.weekly_simulado_answers FROM authenticated, anon;
GRANT SELECT (id, simulado_id, user_id, question_index, exercise_id, apostila_id, subject, question, options, selected_answer, is_correct, answered_at, created_at) ON public.weekly_simulado_answers TO authenticated;
GRANT ALL ON public.weekly_simulado_answers TO service_role;
-- ===== drizzle/migrations/0003_migration.sql =====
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
  SELECT public.has_role(_user_id,'admin') OR EXISTS (SELECT 1 FROM public.apostila_reviewers WHERE user_id=_user_id)
$$;

DROP POLICY IF EXISTS "Reviewers read reviews" ON public.apostila_reviews;
CREATE POLICY "Reviewers read reviews" ON public.apostila_reviews FOR SELECT TO authenticated
  USING (public.is_reviewer(auth.uid()));

CREATE OR REPLACE FUNCTION public.get_review_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
BEGIN
  IF NOT public.is_reviewer(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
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
  IF NOT public.is_reviewer(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN (SELECT jsonb_build_object('id',a.id,'title',a.title,'category',a.category,'content',a.content,'published',a.published,'status',a.status::text,
    'pages',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'content',p.content) ORDER BY p.position) FROM public.apostila_pages p WHERE p.apostila_id=a.id),'[]'::jsonb))
    FROM public.apostilas a WHERE a.id=_apostila_id);
END $$;

CREATE OR REPLACE FUNCTION public.submit_apostila_review(_apostila_id uuid, _verdict text, _notes text DEFAULT NULL, _content text DEFAULT NULL, _page_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _pub boolean;
BEGIN
  IF NOT public.is_reviewer(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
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
