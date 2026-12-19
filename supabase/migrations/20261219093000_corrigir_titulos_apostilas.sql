-- Títulos com erro óbvio (autorizado por Kaique em 19/12/2026).
-- Idempotente: replace só das formas erradas conhecidas, só em títulos.
DO $$
DECLARE
  t text;
  pairs text[][] := ARRAY[
    ['Eleboração', 'Elaboração'],
    ['Eleboracao', 'Elaboração'],
    ['resumo para op exame', 'Resumo para o exame'],
    ['Resumo para op exame', 'Resumo para o exame'],
    ['Gerencia de Memoria', 'Gerência de Memória'],
    ['Gerência de Memoria', 'Gerência de Memória'],
    ['Gramaticas', 'Gramáticas'],
    ['Metodos', 'Métodos'],
    ['Comutacao', 'Comutação'],
    ['COMUTACAO', 'COMUTAÇÃO']
  ];
  pair text[];
BEGIN
  FOREACH t IN ARRAY ARRAY['apostilas','apostila_lessons','apostila_pages','apostila_modules','apostila_chapters'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      FOREACH pair SLICE 1 IN ARRAY pairs LOOP
        EXECUTE format('UPDATE public.%I SET title = replace(title, $1, $2) WHERE title LIKE $3', t)
          USING pair[1], pair[2], '%' || pair[1] || '%';
      END LOOP;
    END IF;
  END LOOP;
END $$;
