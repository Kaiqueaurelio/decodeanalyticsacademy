-- Correção autorizada por Kaique em 19/12/2026: acentos perdidos na
-- importação das apostilas e placeholder editorial "[nome a confirmar]".
-- Idempotente: replace só das palavras conhecidas (caixa alta/baixa/
-- capitalizada), com fronteira de palavra, em títulos e conteúdos.
-- Nenhuma outra palavra é tocada; rodar de novo não muda nada.

DO $$
DECLARE
  pair TEXT[];
  pairs TEXT[][] := ARRAY[
    ['INTRODUCAO', 'INTRODUÇÃO'],
    ['Introducao', 'Introdução'],
    ['introducao', 'introdução'],
    ['REFERENCIAS', 'REFERÊNCIAS'],
    ['Referencias', 'Referências'],
    ['referencias', 'referências'],
    ['COMUTACAO', 'COMUTAÇÃO'],
    ['Comutacao', 'Comutação'],
    ['comutacao', 'comutação'],
    ['PRECISAO', 'PRECISÃO'],
    ['Precisao', 'Precisão'],
    ['precisao', 'precisão'],
    ['APROXIMACAO', 'APROXIMAÇÃO'],
    ['Aproximacao', 'Aproximação'],
    ['aproximacao', 'aproximação']
  ];
BEGIN
  FOREACH pair SLICE 1 IN ARRAY pairs LOOP
    UPDATE public.apostilas
       SET title = regexp_replace(title, '\m' || pair[1] || '\M', pair[2], 'g'),
           content = regexp_replace(COALESCE(content, ''), '\m' || pair[1] || '\M', pair[2], 'g')
     WHERE title ~ ('\m' || pair[1] || '\M')
        OR COALESCE(content, '') ~ ('\m' || pair[1] || '\M');

    UPDATE public.apostila_lessons
       SET title = regexp_replace(title, '\m' || pair[1] || '\M', pair[2], 'g'),
           content_md = regexp_replace(content_md, '\m' || pair[1] || '\M', pair[2], 'g')
     WHERE title ~ ('\m' || pair[1] || '\M')
        OR content_md ~ ('\m' || pair[1] || '\M');

    UPDATE public.apostila_pages
       SET title = regexp_replace(title, '\m' || pair[1] || '\M', pair[2], 'g'),
           content = regexp_replace(content, '\m' || pair[1] || '\M', pair[2], 'g')
     WHERE title ~ ('\m' || pair[1] || '\M')
        OR content ~ ('\m' || pair[1] || '\M');

    UPDATE public.apostila_modules
       SET title = regexp_replace(title, '\m' || pair[1] || '\M', pair[2], 'g')
     WHERE title ~ ('\m' || pair[1] || '\M');

    UPDATE public.apostila_chapters
       SET title = regexp_replace(title, '\m' || pair[1] || '\M', pair[2], 'g')
     WHERE title ~ ('\m' || pair[1] || '\M');
  END LOOP;
END $$;

-- Placeholder editorial: remove sem inventar nome, limpando espaços
-- duplicados e espaço antes de pontuação resultantes da remoção.
UPDATE public.apostilas
   SET content = regexp_replace(
         regexp_replace(
           regexp_replace(COALESCE(content, ''), '\[\s*nome a confirmar\s*\]', '', 'gi'),
           ' {2,}', ' ', 'g'),
         ' +([.,;:!?])', '\1', 'g')
 WHERE COALESCE(content, '') ~* '\[\s*nome a confirmar\s*\]';

UPDATE public.apostila_lessons
   SET content_md = regexp_replace(
         regexp_replace(
           regexp_replace(content_md, '\[\s*nome a confirmar\s*\]', '', 'gi'),
           ' {2,}', ' ', 'g'),
         ' +([.,;:!?])', '\1', 'g')
 WHERE content_md ~* '\[\s*nome a confirmar\s*\]';

UPDATE public.apostila_pages
   SET content = regexp_replace(
         regexp_replace(
           regexp_replace(content, '\[\s*nome a confirmar\s*\]', '', 'gi'),
           ' {2,}', ' ', 'g'),
         ' +([.,;:!?])', '\1', 'g')
 WHERE content ~* '\[\s*nome a confirmar\s*\]';
