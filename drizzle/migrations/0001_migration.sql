-- Hardening: funções perigosas só pelo servidor
REVOKE EXECUTE ON FUNCTION public.maximize_user_gamification(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.complete_semesters_upto_five(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.complete_semesters_six_to_eight(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.complete_fifth_semester_apostilas(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.force_complete_semesters_upto_five(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_email_for_ra(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_study_activity(uuid,integer,integer,integer,integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.log_study_activity(uuid,integer,integer,integer,integer,integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_user_completely(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_apostila_difficulty_heatmap() FROM PUBLIC, anon;

-- Busca semântica (estava com SQL quebrado)
CREATE OR REPLACE FUNCTION public.match_semantic_content(query_embedding vector, match_threshold double precision, match_count integer)
RETURNS TABLE(id uuid, apostila_id uuid, title text, content text, similarity double precision, type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS public.exercises LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  DELETE FROM public.exercises WHERE id = _exercise_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_exercises_for_apostila(_apostila_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  DELETE FROM public.exercises WHERE apostila_id = _apostila_id;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;

-- Rate limit de login (usado só pelo servidor)
CREATE OR REPLACE FUNCTION public.auth_rate_limit_check(_identifier text, _ip_address text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.auth_attempts;
BEGIN
  SELECT * INTO r FROM public.auth_attempts WHERE identifier = _identifier ORDER BY last_attempt DESC NULLS LAST LIMIT 1;
  IF r.locked_until IS NOT NULL AND r.locked_until > now() THEN
    RETURN jsonb_build_object('allowed', false, 'retry_after_seconds', CEIL(EXTRACT(EPOCH FROM r.locked_until - now()))::int);
  END IF;
  RETURN jsonb_build_object('allowed', true);
END $$;

CREATE OR REPLACE FUNCTION public.auth_rate_limit_record(_identifier text, _ip_address text, _success boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
REVOKE EXECUTE ON FUNCTION public.auth_rate_limit_check(text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auth_rate_limit_record(text,text,boolean) FROM PUBLIC, anon, authenticated;

-- Simulado semanal
CREATE OR REPLACE FUNCTION public.get_simulado_answer_reveals(_simulado_id uuid)
RETURNS TABLE(id uuid, correct_answer text, explanation text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT a.id, a.correct_answer, a.explanation FROM public.weekly_simulado_answers a
  WHERE a.simulado_id = _simulado_id AND a.user_id = auth.uid() AND a.selected_answer IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.finish_weekly_simulado(_simulado_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id,title,company_name,company_logo_url,description,requirements,location,type,salary_range,is_active,published_at
  FROM public.jobs WHERE is_active = true ORDER BY published_at DESC NULLS LAST;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_jobs() TO anon, authenticated;

-- Relatório do aluno (admin)
CREATE OR REPLACE FUNCTION public.get_student_performance_report(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS public.apostila_pages LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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