-- Rodada final 19/12/2026:
-- 1) create_weekly_simulado: fallback do cliente quando a Edge Function
--    generate-weekly-simulado falha/não está deployada. SECURITY DEFINER:
--    gabarito (exercise_answers) nunca é lido pelo cliente.
-- 2) apostila_page_progress.scroll_fraction: fração rolada da apostila
--    para o card "Continue de onde parou" refletir leitura real.

ALTER TABLE public.apostila_page_progress
  ADD COLUMN IF NOT EXISTS scroll_fraction numeric;

CREATE OR REPLACE FUNCTION public.create_weekly_simulado(_restart boolean DEFAULT false)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_week_start date;
  v_existing public.weekly_simulados%ROWTYPE;
  v_simulado_id uuid;
  v_total integer;
  v_scope text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_week_start := (date_trunc('week', (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1) - interval '1 day')::date;
  v_scope := public.get_content_scope(v_user);

  SELECT * INTO v_existing
  FROM public.weekly_simulados
  WHERE user_id = v_user AND week_start = v_week_start
  ORDER BY started_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF _restart AND v_existing.status = 'finished' THEN
      DELETE FROM public.weekly_simulados WHERE id = v_existing.id AND user_id = v_user;
    ELSE
      RETURN json_build_object('simulado_id', v_existing.id, 'status', v_existing.status, 'resumed', v_existing.status = 'in_progress');
    END IF;
  END IF;

  CREATE TEMP TABLE _simulado_pool ON COMMIT DROP AS
  SELECT e.id AS exercise_id, e.apostila_id, a.category AS subject,
         e.question, e.options, ea.correct_answer, ea.explanation,
         EXISTS (
           SELECT 1 FROM public.apostila_page_progress pp
           WHERE pp.user_id = v_user AND pp.apostila_id = e.apostila_id
         ) AS ja_lida
  FROM public.exercises e
  JOIN public.apostilas a ON a.id = e.apostila_id AND a.published = true
  JOIN public.exercise_answers ea ON ea.exercise_id = e.id
  WHERE e.type IN ('objective', 'multiple_choice')
    AND jsonb_typeof(e.options::jsonb) = 'array'
    AND jsonb_array_length(e.options::jsonb) >= 2
    AND upper(trim(coalesce(ea.correct_answer, ''))) ~ '^[A-E]$'
    AND ascii(upper(trim(ea.correct_answer))) - 65 < jsonb_array_length(e.options::jsonb)
    AND length(trim(coalesce(e.question, ''))) > 0
    AND (
      (v_scope = 'enem_only' AND a.category IN ('ENEM', 'Simulados ENEM'))
      OR (v_scope IS DISTINCT FROM 'enem_only' AND (a.category IS NULL OR a.category NOT IN ('ENEM', 'Simulados ENEM')))
    );

  SELECT count(*) INTO v_total FROM _simulado_pool;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'Ainda não há exercícios com gabarito disponível para montar um simulado.';
  END IF;

  INSERT INTO public.weekly_simulados (user_id, week_start, status, total_questions)
  VALUES (v_user, v_week_start, 'in_progress', LEAST(20, v_total))
  RETURNING id INTO v_simulado_id;

  INSERT INTO public.weekly_simulado_answers
    (simulado_id, user_id, question_index, exercise_id, apostila_id, subject, question, options, correct_answer, explanation)
  SELECT v_simulado_id, v_user,
         (row_number() OVER (ORDER BY ja_lida DESC, random())) - 1,
         exercise_id, apostila_id, subject, question, options::jsonb,
         upper(trim(correct_answer)), explanation
  FROM (
    SELECT *, row_number() OVER (PARTITION BY apostila_id ORDER BY ja_lida DESC, random()) AS por_apostila
    FROM _simulado_pool
  ) ranked
  WHERE por_apostila <= 2
  ORDER BY ja_lida DESC, random()
  LIMIT 20;

  SELECT count(*) INTO v_total FROM public.weekly_simulado_answers WHERE simulado_id = v_simulado_id;
  UPDATE public.weekly_simulados SET total_questions = v_total WHERE id = v_simulado_id;

  RETURN json_build_object('simulado_id', v_simulado_id, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.create_weekly_simulado(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_weekly_simulado(boolean) TO authenticated;
