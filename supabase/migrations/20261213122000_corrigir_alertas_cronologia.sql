-- Corrige os 3 alertas cronológicos abertos (13/12/2026):
--   1. Apostila de Cálculo Numérico (38deb8b2) — page_dates_out_of_order
--   2. Introdução às Ferramentas de Análise de Dados (b132f212) — page_dates_out_of_order
--   3. Busca A estrela 29/04/26 (849fd5d7) — page_title_missing_date
--
-- Regra (run_apostila_chronology_validation_internal, migration 20260820100000):
-- páginas são percorridas por position; a data da página é a primeira data
-- DD/MM/AAAA do título (ou, sem data no título, a única data do conteúdo).
-- Título sem data + conteúdo com data = page_title_missing_date (aviso).
-- Data do título menor que a da página anterior = page_dates_out_of_order (erro).
--
-- Correção segura e condicional, sem apagar conteúdo:
--   a) página sem data no título e com exatamente UMA data no conteúdo ganha
--      a data no fim do título (com mais de uma, não mexe: viraria mismatch);
--   b) apostila com datas de título fora de ordem tem position renumerado
--      pela data efetiva da aula (o leitor já ordena cronologicamente, então
--      a ordem que o aluno vê não muda; position passa a concordar com ela);
--   c) revalida as 3 apostilas e marca como resolvidos os alertas abertos
--      cuja condição não existe mais na validação nova (o diagnóstico nunca
--      resolve alerta sozinho: sem este passo, o contador fica preso).
-- Idempotente: rodar de novo não duplica data no título nem renumera à toa.

-- (a) Data no título onde falta e o conteúdo tem exatamente uma data.
WITH alvo AS (
  SELECT p.id,
         p.title,
         (ARRAY(
           SELECT DISTINCT public.parse_apostila_date(m[1], m[2], m[3])
             FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
            WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL
         ))[1] AS unica_data
    FROM public.apostila_pages p
   WHERE p.apostila_id IN (
           '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid,
           'b132f212-5ede-4522-92d3-b0ead2cd8ce2'::uuid,
           '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid)
     AND coalesce(p.title, '') !~ '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'
     AND (SELECT count(DISTINCT public.parse_apostila_date(m[1], m[2], m[3]))
            FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
           WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL) = 1
)
UPDATE public.apostila_pages p
   SET title = btrim(alvo.title) || ' — ' || to_char(alvo.unica_data, 'DD/MM/YYYY')
  FROM alvo
 WHERE p.id = alvo.id
   AND alvo.unica_data IS NOT NULL;

-- (b) Renumerar position pela data efetiva, só onde há fora-de-ordem.
DO $$
DECLARE
  v_apostila uuid;
  v_fora_de_ordem boolean;
BEGIN
  FOREACH v_apostila IN ARRAY ARRAY[
    '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid,
    'b132f212-5ede-4522-92d3-b0ead2cd8ce2'::uuid
  ]
  LOOP
    WITH paginas AS (
      SELECT p.id,
             p.position,
             coalesce(
               public.parse_apostila_date(
                 (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[1],
                 (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[2],
                 (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[3]),
               CASE WHEN (SELECT count(DISTINCT public.parse_apostila_date(m[1], m[2], m[3]))
                            FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
                           WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL) = 1
                    THEN (ARRAY(
                           SELECT DISTINCT public.parse_apostila_date(m[1], m[2], m[3])
                             FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
                            WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL))[1]
               END
             ) AS data_efetiva
        FROM public.apostila_pages p
       WHERE p.apostila_id = v_apostila
    ),
    sequencia AS (
      SELECT data_efetiva,
             lag(data_efetiva) OVER (ORDER BY position) AS anterior
        FROM paginas
       WHERE data_efetiva IS NOT NULL
    )
    SELECT EXISTS (SELECT 1 FROM sequencia WHERE anterior IS NOT NULL AND data_efetiva < anterior)
      INTO v_fora_de_ordem;

    IF v_fora_de_ordem THEN
      -- Desloca antes para não colidir com eventual unique (apostila_id, position).
      UPDATE public.apostila_pages
         SET position = position + 100000
       WHERE apostila_id = v_apostila;

      WITH paginas AS (
        SELECT p.id,
               p.position - 100000 AS posicao_original,
               coalesce(
                 public.parse_apostila_date(
                   (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[1],
                   (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[2],
                   (regexp_match(coalesce(p.title, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})'))[3]),
                 CASE WHEN (SELECT count(DISTINCT public.parse_apostila_date(m[1], m[2], m[3]))
                              FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
                             WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL) = 1
                      THEN (ARRAY(
                             SELECT DISTINCT public.parse_apostila_date(m[1], m[2], m[3])
                               FROM regexp_matches(coalesce(p.content, ''), '([0-3][0-9])[/.-]([0-1][0-9])[/.-]((19|20)[0-9]{2})', 'g') AS m
                              WHERE public.parse_apostila_date(m[1], m[2], m[3]) IS NOT NULL))[1]
                 END
               ) AS data_efetiva
          FROM public.apostila_pages p
         WHERE p.apostila_id = v_apostila
      ),
      ordenadas AS (
        SELECT id,
               (SELECT min(posicao_original) FROM paginas)
                 + row_number() OVER (
                     ORDER BY data_efetiva NULLS LAST, posicao_original
                   ) - 1 AS nova_posicao
          FROM paginas
      )
      UPDATE public.apostila_pages p
         SET position = o.nova_posicao
        FROM ordenadas o
       WHERE p.id = o.id;
    END IF;
  END LOOP;
END $$;

-- (c) Revalidar e resolver alertas cuja condição sumiu.
DO $$
DECLARE
  v_apostila uuid;
  v_run_id uuid;
BEGIN
  FOREACH v_apostila IN ARRAY ARRAY[
    '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid,
    'b132f212-5ede-4522-92d3-b0ead2cd8ce2'::uuid,
    '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid
  ]
  LOOP
    IF to_regprocedure('public.run_apostila_chronology_validation_internal(uuid,text,uuid)') IS NOT NULL THEN
      v_run_id := (public.run_apostila_chronology_validation_internal(
                     v_apostila, 'correcao_alertas_cronologia', NULL) ->> 'run_id')::uuid;

      UPDATE public.apostila_validation_alerts a
         SET status = 'resolved'
        FROM public.apostila_validation_issues i
       WHERE a.issue_id = i.id
         AND a.apostila_id = v_apostila
         AND a.status = 'open'
         AND NOT EXISTS (
               SELECT 1
                 FROM public.apostila_validation_issues atual
                WHERE atual.run_id = v_run_id
                  AND atual.code = i.code
                  AND atual.page_id IS NOT DISTINCT FROM i.page_id
             );
    END IF;
  END LOOP;
END $$;
