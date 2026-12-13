-- Riscos médios do teste ofensivo de 05/12/2026.
-- RPCs SECURITY DEFINER passam a exigir admin; quiz_submissions não é
-- mais gravável pelo aluno (forja de nota), só leitura do próprio.

CREATE OR REPLACE FUNCTION public.update_materials_order(payload jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  item jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized' USING errcode = '42501';
  END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(payload)
  LOOP
    UPDATE public.apostila_materials
    SET sort_order = (item->>'sort_order')::int
    WHERE id = (item->>'id')::uuid;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.update_materials_order(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_materials_order(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.snapshot_apostila_version(_apostila_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_id UUID;
    v_title TEXT;
    v_content TEXT;
    v_category TEXT;
    v_semester INTEGER;
    v_course TEXT[];
    v_saved_date DATE;
    v_user_id UUID := auth.uid();
BEGIN
    IF v_user_id IS NULL OR NOT public.has_role(v_user_id, 'admin') THEN
        RAISE EXCEPTION 'not authorized' USING errcode = '42501';
    END IF;
    SELECT title, content, category, semester, course, saved_date
    INTO v_title, v_content, v_category, v_semester, v_course, v_saved_date
    FROM public.apostilas
    WHERE id = _apostila_id;

    INSERT INTO public.apostila_versions (
        apostila_id, title, content, category, semester, course, saved_date, created_by
    ) VALUES (
        _apostila_id, v_title, v_content, v_category, v_semester, v_course, v_saved_date, v_user_id
    ) RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.snapshot_apostila_version(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.snapshot_apostila_version(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.log_user_action(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_user_action(text, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can manage their own submissions" ON public.quiz_submissions;
DROP POLICY IF EXISTS "Users can view their own submissions" ON public.quiz_submissions;
CREATE POLICY "Users can view their own submissions"
ON public.quiz_submissions FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
