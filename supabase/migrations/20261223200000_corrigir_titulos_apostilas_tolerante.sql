-- Decode Analytics Academy — títulos das apostilas, segunda passada tolerante
-- (autorizado por Kaique em 23/12/2026).
--
-- Por que a 20261223180000 não pegou: a guarda era title = 'antigo' exato,
-- caractere a caractere, a partir do título versionado. A prova logada de
-- 23/12/2026 mostrou a listagem ainda com 'APOSTILA BUSCA HEURÍSTICA
-- 22/04/26' (id 5bece10e-76e8-4eac-ab30-27c8d6f856da) depois da publicação
-- com CI verde — ou seja, o título real no banco difere do versionado em
-- algo invisível na tela (espaço sobrando no fim/meio, acento decomposto
-- NFD, caixa) ou a migration ainda não tinha aplicado em produção na hora
-- da prova. UPDATE com guarda exata casa 0 linhas em silêncio nesses casos.
--
-- Esta migration repete as mesmas 11 correções (nenhum título novo) com
-- guarda tolerante: compara o título normalizado — sem espaços sobrando,
-- caixa baixa, sem acentos (pré-compostos via translate e combinantes
-- removidos) — com as variantes antigas também normalizadas. Continua
-- cirúrgica por id exato, não toca título já correto (a forma normalizada
-- do título correto não está na lista de variantes antigas, exceto onde a
-- correção é só de caixa/acento — nesses casos o AND title <> destino
-- garante idempotência) e é idempotente: rodar de novo muda 0 linhas.

-- 1) Gestão De Projetos (Elaboração/Eleboração de Orçamentos)
update public.apostilas
   set title = 'Gestão de Projetos Elaboração de Orçamentos',
       updated_at = now()
 where id = '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid
   and title <> 'Gestão de Projetos Elaboração de Orçamentos'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       in ('gestao de projetos eleboracao de orcamentos',
           'gestao de projetos elaboracao de orcamentos');

-- 2) Do zero ao Multiplayer unity -> Unity
update public.apostilas
   set title = 'Do zero ao Multiplayer Unity',
       updated_at = now()
 where id = '1bac6248-fab4-4c5c-a915-d65fc7feaa36'::uuid
   and title <> 'Do zero ao Multiplayer Unity'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'do zero ao multiplayer unity';

-- 3) resumo NP2 Autômatos -> Resumo NP2 Autômatos
update public.apostilas
   set title = 'Resumo NP2 Autômatos',
       updated_at = now()
 where id = '2f7f7d06-7e6a-4fc4-841f-73a734dec26e'::uuid
   and title <> 'Resumo NP2 Autômatos'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'resumo np2 automatos';

-- 4) APOSTILA BUSCA HEURÍSTICA 22/04/26 -> Apostila Busca Heurística
--    (título real observado na prova logada de 23/12/2026)
update public.apostilas
   set title = 'Apostila Busca Heurística',
       updated_at = now()
 where id = '5bece10e-76e8-4eac-ab30-27c8d6f856da'::uuid
   and title <> 'Apostila Busca Heurística'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'apostila busca heuristica 22/04/26';

-- 5) resumo prova linguagem informais e autônomatos
update public.apostilas
   set title = 'Resumo prova linguagens formais e autômatos',
       updated_at = now()
 where id = '6f3b59e8-dcf5-42cd-84ea-d8a4fbd51d29'::uuid
   and title <> 'Resumo prova linguagens formais e autômatos'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'resumo prova linguagem informais e autonomatos';

-- 6) gerencia de memoria android -> Gerência de memória Android
update public.apostilas
   set title = 'Gerência de memória Android',
       updated_at = now()
 where id = '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid
   and title <> 'Gerência de memória Android'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'gerencia de memoria android';

-- 7) Busca A estrela 29/04/26 -> Busca A estrela
update public.apostilas
   set title = 'Busca A estrela',
       updated_at = now()
 where id = '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid
   and title <> 'Busca A estrela'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'busca a estrela 29/04/26';

-- 8) Gramáticas geram linguagens produzindo cadeias 23/04/26 (com/sem acento)
update public.apostilas
   set title = 'Gramáticas geram linguagens produzindo cadeias',
       updated_at = now()
 where id = '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid
   and title <> 'Gramáticas geram linguagens produzindo cadeias'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'gramaticas geram linguagens produzindo cadeias 23/04/26';

-- 9) resumo NP1 -> Resumo NP1
update public.apostilas
   set title = 'Resumo NP1',
       updated_at = now()
 where id = 'a7a085da-bc81-4083-9211-3a1a2f4ef923'::uuid
   and title <> 'Resumo NP1'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'resumo np1';

-- 10) Sistema Cartesiano 27/04/26 -> Sistema Cartesiano
update public.apostilas
   set title = 'Sistema Cartesiano',
       updated_at = now()
 where id = 'dbe998de-0bd8-43f3-9cee-fa2c58b6f4e7'::uuid
   and title <> 'Sistema Cartesiano'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       = 'sistema cartesiano 27/04/26';

-- 11) ENEM — Filosofia: Ética e Moral (Apostila de Teste) -> sem o sufixo
--     (conteúdo real; continua publicada, só o rótulo de teste sai)
update public.apostilas
   set title = 'ENEM — Filosofia: Ética e Moral',
       updated_at = now()
 where id = '31deb15f-f339-46f6-89bd-19b86b81628d'::uuid
   and title <> 'ENEM — Filosofia: Ética e Moral'
   and translate(lower(btrim(regexp_replace(regexp_replace(title, E'[\u0300-\u036f]', '', 'g'), '\s+', ' ', 'g'))),
                 'áàâãéèêíïóôõöúç', 'aaaaeeeiiioooouc')
       in ('enem — filosofia: etica e moral (apostila de teste)',
           'enem - filosofia: etica e moral (apostila de teste)');
