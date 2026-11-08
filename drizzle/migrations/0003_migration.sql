CREATE TABLE public.apostila_reviewers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.apostila_reviewers TO authenticated;
GRANT ALL ON public.apostila_reviewers TO service_role;
ALTER TABLE public.apostila_reviewers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reviewer sees self, admin sees all" ON public.apostila_reviewers FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.apostila_reviews (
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
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_role(_user_id,'admin') OR EXISTS (SELECT 1 FROM public.apostila_reviewers WHERE user_id=_user_id)
$$;

CREATE POLICY "Reviewers read reviews" ON public.apostila_reviews FOR SELECT TO authenticated
  USING (public.is_reviewer(auth.uid()));

CREATE OR REPLACE FUNCTION public.get_review_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.is_reviewer(auth.uid()) THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN (SELECT jsonb_build_object('id',a.id,'title',a.title,'category',a.category,'content',a.content,'published',a.published,'status',a.status::text,
    'pages',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'content',p.content) ORDER BY p.position) FROM public.apostila_pages p WHERE p.apostila_id=a.id),'[]'::jsonb))
    FROM public.apostilas a WHERE a.id=_apostila_id);
END $$;

CREATE OR REPLACE FUNCTION public.submit_apostila_review(_apostila_id uuid, _verdict text, _notes text DEFAULT NULL, _content text DEFAULT NULL, _page_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  UPDATE public.apostilas SET published=true, status='liberada', updated_at=now() WHERE id=_apostila_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_reviewer(_email text, _enabled boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not authorized'; END IF;
  RETURN QUERY SELECT r.user_id, p.full_name, p.email, p.ra, r.created_at FROM public.apostila_reviewers r JOIN public.profiles p ON p.user_id=r.user_id ORDER BY r.created_at DESC;
END $$;

REVOKE EXECUTE ON FUNCTION public.is_reviewer(uuid), public.get_review_queue(), public.get_review_apostila(uuid), public.submit_apostila_review(uuid,text,text,text,uuid), public.admin_release_apostila(uuid), public.admin_set_reviewer(text,boolean), public.admin_list_reviewers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_reviewer(uuid), public.get_review_queue(), public.get_review_apostila(uuid), public.submit_apostila_review(uuid,text,text,text,uuid), public.admin_release_apostila(uuid), public.admin_set_reviewer(text,boolean), public.admin_list_reviewers() TO authenticated;