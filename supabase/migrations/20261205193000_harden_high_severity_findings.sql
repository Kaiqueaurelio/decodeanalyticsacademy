-- Correções dos achados de severidade alta do teste ofensivo de 05/12/2026.
-- 1) Upload: materials só admin; respostas-foto só na pasta do próprio usuário.
-- 2) Limites de tamanho/MIME nos buckets (sem HTML/SVG executável).
-- 3) respostas-foto privado (leitura só dono/admin).
-- 4) Metadata de cadastro não concede escopo: account_type/ra só valem
--    quando o e-mail é o endereço RA emitido pelo servidor (ra-auth).

-- ---------- buckets: limites ----------
UPDATE storage.buckets
SET file_size_limit = 524288000, -- 500 MB (aulas em vídeo)
    allowed_mime_types = ARRAY[
      'image/png','image/jpeg','image/webp','image/gif',
      'video/mp4','video/webm','video/quicktime',
      'audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/webm',
      'application/pdf','text/plain'
    ]
WHERE id = 'materials';

UPDATE storage.buckets
SET public = false,
    file_size_limit = 10485760, -- 10 MB
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp','application/pdf']
WHERE id = 'respostas-foto';

-- ---------- storage policies: materials ----------
DROP POLICY IF EXISTS "Authenticated users can upload to materials" ON storage.objects;
DROP POLICY IF EXISTS "materials admin insert" ON storage.objects;
CREATE POLICY "materials admin insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'materials' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "materials admin update" ON storage.objects;
CREATE POLICY "materials admin update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'materials' AND public.has_role(auth.uid(), 'admin'))
WITH CHECK (bucket_id = 'materials' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "materials admin delete" ON storage.objects;
CREATE POLICY "materials admin delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'materials' AND public.has_role(auth.uid(), 'admin'));

-- ---------- storage policies: respostas-foto ----------
DROP POLICY IF EXISTS "Public read access for respostas-foto" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload to respostas-foto" ON storage.objects;

DROP POLICY IF EXISTS "respostas-foto owner insert" ON storage.objects;
CREATE POLICY "respostas-foto owner insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'respostas-foto'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "respostas-foto owner or admin select" ON storage.objects;
CREATE POLICY "respostas-foto owner or admin select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'respostas-foto'
  AND ((storage.foldername(name))[1] = auth.uid()::text
       OR public.has_role(auth.uid(), 'admin'))
);

DROP POLICY IF EXISTS "respostas-foto owner or admin delete" ON storage.objects;
CREATE POLICY "respostas-foto owner or admin delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'respostas-foto'
  AND ((storage.foldername(name))[1] = auth.uid()::text
       OR public.has_role(auth.uid(), 'admin'))
);

-- ---------- handle_new_user: metadata não concede escopo ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  _ra text;
  _account_type text;
BEGIN
  -- Só aceita RA/account_type='ra' quando o e-mail é o endereço RA
  -- emitido pelo servidor (ra-auth). Cadastro direto com metadata
  -- forjada vira conta comum 'email', sem escopo ampliado.
  IF NEW.email ~ '^[a-z0-9]+@ra\.unip\.local$'
     AND upper(split_part(NEW.email, '@', 1)) = upper(COALESCE(NEW.raw_user_meta_data->>'ra', '')) THEN
    _ra := upper(NEW.raw_user_meta_data->>'ra');
    _account_type := 'ra';
  ELSE
    _ra := NULL;
    _account_type := 'email';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email, ra, account_type)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name',
      CASE WHEN _ra IS NOT NULL THEN 'Aluno UNIP ' || _ra ELSE split_part(NEW.email, '@', 1) END),
    COALESCE(NEW.email, ''),
    _ra,
    _account_type
  )
  ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;

-- ---------- get_content_scope: 'full' só com vínculo RA comprovado ----------
CREATE OR REPLACE FUNCTION public.get_content_scope(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF _user_id IS NULL THEN RETURN NULL; END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> _user_id
     AND NOT EXISTS (
       SELECT 1 FROM public.user_roles
       WHERE user_id = auth.uid() AND role = 'admin'::public.app_role
     ) THEN
    RAISE EXCEPTION 'not authorized' USING errcode = '42501';
  END IF;
  RETURN (
    SELECT CASE
      WHEN EXISTS (SELECT 1 FROM public.user_roles
                   WHERE user_id = _user_id AND role = 'admin'::public.app_role)
        THEN 'full'
      WHEN account_type = 'ra' AND ra IS NOT NULL
           AND lower(email) = lower(ra) || '@ra.unip.local'
        THEN 'full'
      ELSE COALESCE(content_scope, 'enem_only')
    END
    FROM public.profiles WHERE user_id = _user_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_content_scope(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_content_scope(uuid) TO authenticated;
