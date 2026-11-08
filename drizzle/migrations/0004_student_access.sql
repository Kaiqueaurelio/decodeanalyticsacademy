CREATE TABLE public.student_access (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  semesters smallint[] NOT NULL DEFAULT '{}',
  subjects text[] NOT NULL DEFAULT '{}',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_access TO authenticated;
GRANT ALL ON public.student_access TO service_role;
ALTER TABLE public.student_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own access or admin" ON public.student_access FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.admin_list_students() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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

REVOKE EXECUTE ON FUNCTION public.admin_list_students(), public.admin_update_student_access(uuid,smallint[],text[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_students(), public.admin_update_student_access(uuid,smallint[],text[],text) TO authenticated;