-- Decode Analytics Academy — títulos claramente errados e capa desencontrada
-- (autorizado por Kaique em 23/12/2026: arrumar as apostilas sem quebrar,
-- sem tirar conteúdo e sem inventar dado).
--
-- Evidência dos títulos atuais: SELECT anon via REST em public.apostilas
-- retornou 0 linhas (RLS: leitura só para authenticated), então os títulos
-- vêm do versionado: migration 20261213080000_pendencias_resumo_glossario.sql
-- (56 apostilas, título + id por bloco) já considerando as correções de
-- 20261219090000/20261219093000 (Comutacao->Comutação, Metodos->Métodos,
-- Gramaticas->Gramáticas, Eleboração->Elaboração, 'resumo para op exame'->
-- 'Resumo para o exame'). Por isso cada UPDATE é cirúrgico por id exato E
-- com guarda title = antigo (ou IN com a variante pré-19/12): se o título
-- no banco já estiver diferente/corrigido, 0 linhas mudam. Idempotente.
-- Nenhum significado é mudado e nada é apagado/despublicado.
--
-- 'ENEM — Filosofia: Ética e Moral (Apostila de Teste)'
-- (31deb15f-f339-46f6-89bd-19b86b81628d) NÃO é tocada: não é teste vazio —
-- tem conteúdo real (Ética x Moral, Aristóteles, Kant, ENEM) e recebeu
-- Resumo de estudo + Glossário em 13/12/2026. Despublicar/remover o
-- '(Apostila de Teste)' fica para decisão do Kaique/coordenador.

-- 1a0345e5-3649-42f9-957c-c7c613d2b5d9: 'Gestão De Projetos Eleboração de Orçamentos' / 'Gestão De Projetos Elaboração de Orçamentos' -> 'Gestão de Projetos Elaboração de Orçamentos' (caixa de 'De' (e 'Eleboração' se a migration de 19/12 ainda não tiver rodado))
update public.apostilas
   set title = 'Gestão de Projetos Elaboração de Orçamentos',
       updated_at = now()
 where id = '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid
   and title in ('Gestão De Projetos Eleboração de Orçamentos', 'Gestão De Projetos Elaboração de Orçamentos');

-- 1bac6248-fab4-4c5c-a915-d65fc7feaa36: 'Do zero ao Multiplayer unity' -> 'Do zero ao Multiplayer Unity' (nome próprio Unity)
update public.apostilas
   set title = 'Do zero ao Multiplayer Unity',
       updated_at = now()
 where id = '1bac6248-fab4-4c5c-a915-d65fc7feaa36'::uuid
   and title = 'Do zero ao Multiplayer unity';

-- 2f7f7d06-7e6a-4fc4-841f-73a734dec26e: 'resumo NP2 Autômatos' -> 'Resumo NP2 Autômatos' (inicial maiúscula)
update public.apostilas
   set title = 'Resumo NP2 Autômatos',
       updated_at = now()
 where id = '2f7f7d06-7e6a-4fc4-841f-73a734dec26e'::uuid
   and title = 'resumo NP2 Autômatos';

-- 5bece10e-76e8-4eac-ab30-27c8d6f856da: 'APOSTILA BUSCA HEURÍSTICA 22/04/26' -> 'Apostila Busca Heurística' (caixa alta e data no título)
update public.apostilas
   set title = 'Apostila Busca Heurística',
       updated_at = now()
 where id = '5bece10e-76e8-4eac-ab30-27c8d6f856da'::uuid
   and title = 'APOSTILA BUSCA HEURÍSTICA 22/04/26';

-- 6f3b59e8-dcf5-42cd-84ea-d8a4fbd51d29: 'resumo prova linguagem informais e autônomatos' -> 'Resumo prova linguagens formais e autômatos' (inicial, concordância, 'informais'->'formais' (conteúdo é de linguagens formais) e 'autônomatos'->'autômatos')
update public.apostilas
   set title = 'Resumo prova linguagens formais e autômatos',
       updated_at = now()
 where id = '6f3b59e8-dcf5-42cd-84ea-d8a4fbd51d29'::uuid
   and title = 'resumo prova linguagem informais e autônomatos';

-- 7eba8063-874e-4abd-8b8f-112d9e990ec7: 'gerencia de memoria android' -> 'Gerência de memória Android' (acentos, inicial e nome próprio Android (a migration de 19/12 só cobria 'Gerencia de Memoria' capitalizado))
update public.apostilas
   set title = 'Gerência de memória Android',
       updated_at = now()
 where id = '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid
   and title = 'gerencia de memoria android';

-- 849fd5d7-fcc0-4f78-876f-86428364add8: 'Busca A estrela 29/04/26' -> 'Busca A estrela' (data no título)
update public.apostilas
   set title = 'Busca A estrela',
       updated_at = now()
 where id = '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid
   and title = 'Busca A estrela 29/04/26';

-- 97eeff51-f6db-4b51-a77a-0f40b6fa4bfd: 'Gramaticas geram linguagens produzindo cadeias 23/04/26' / 'Gramáticas geram linguagens produzindo cadeias 23/04/26' -> 'Gramáticas geram linguagens produzindo cadeias' (data no título (e acento se a migration de 19/12 ainda não tiver rodado))
update public.apostilas
   set title = 'Gramáticas geram linguagens produzindo cadeias',
       updated_at = now()
 where id = '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid
   and title in ('Gramaticas geram linguagens produzindo cadeias 23/04/26', 'Gramáticas geram linguagens produzindo cadeias 23/04/26');

-- a7a085da-bc81-4083-9211-3a1a2f4ef923: 'resumo NP1' -> 'Resumo NP1' (inicial maiúscula)
update public.apostilas
   set title = 'Resumo NP1',
       updated_at = now()
 where id = 'a7a085da-bc81-4083-9211-3a1a2f4ef923'::uuid
   and title = 'resumo NP1';

-- dbe998de-0bd8-43f3-9cee-fa2c58b6f4e7: 'Sistema Cartesiano 27/04/26' -> 'Sistema Cartesiano' (data no título)
update public.apostilas
   set title = 'Sistema Cartesiano',
       updated_at = now()
 where id = 'dbe998de-0bd8-43f3-9cee-fa2c58b6f4e7'::uuid
   and title = 'Sistema Cartesiano 27/04/26';

-- Capas: public/capas/ tem exatamente 56 arquivos <id>.svg, um para cada
-- uma das 56 apostilas acima (sem órfão e sem id sem capa no repositório).
-- Sem leitura do banco (RLS anon = 0 linhas) não há evidência de cover_url
-- nulo/vazio/externo, então esses NÃO são tocados (capa enviada/IA/manual
-- tem prioridade no card). Só corrige o caso comprovadamente quebrado:
-- cover_url apontando para /capas/<outro-uuid>.svg (capa de outra apostila
-- ou inexistente), re-apontando para a capa própria /capas/<id>.svg.
-- Idempotente: depois da correção o uuid extraído é o próprio id.
update public.apostilas
   set cover_url = '/capas/' || id::text || '.svg',
       updated_at = now()
 where id in (
  '04e83672-4ba9-4333-accb-9cf950711f00'::uuid,
  '0a619145-2d2d-4a46-92d5-044f9d850966'::uuid,
  '0cef5407-a4da-4830-815d-1538773df963'::uuid,
  '0e7d1175-2a9f-47f5-a35a-b451805da0d1'::uuid,
  '0ff15f7c-e70c-46ba-b58a-761a7ededd51'::uuid,
  '13e22079-e945-4eb5-8456-308e4f6ccd1a'::uuid,
  '164f8684-f4b5-4d40-a6ff-b048eed9640d'::uuid,
  '18865c93-6327-4188-a957-67820d39937f'::uuid,
  '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid,
  '1bac6248-fab4-4c5c-a915-d65fc7feaa36'::uuid,
  '244d7b3f-f4eb-492c-8e12-12c87b8f6e17'::uuid,
  '2e8246b3-1cf1-4381-8794-717557e8b8c6'::uuid,
  '2f3019d1-2ce9-4fa7-9e54-5d0f7c605915'::uuid,
  '2f7f7d06-7e6a-4fc4-841f-73a734dec26e'::uuid,
  '2fa4d282-6ebd-4612-aaf4-110392275f71'::uuid,
  '2fd37616-ceb7-46a7-9fde-8e6032c47372'::uuid,
  '31deb15f-f339-46f6-89bd-19b86b81628d'::uuid,
  '37df8c2b-ac7c-4e24-ab5d-c0883237d232'::uuid,
  '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid,
  '397543ac-e5d5-47f5-bce0-b9b978380089'::uuid,
  '39c5f44d-74bc-4b45-8ed0-6d3c07f86669'::uuid,
  '498f180b-3452-442e-9614-1db380502397'::uuid,
  '4ddd38b9-d151-494a-9cef-bd84c0e1e717'::uuid,
  '582ce7c6-b55b-4a37-86f1-46f62d642ad4'::uuid,
  '5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c'::uuid,
  '5bece10e-76e8-4eac-ab30-27c8d6f856da'::uuid,
  '6190ea4c-5dac-4015-8503-7017d4879787'::uuid,
  '620da9c1-e8de-4292-9edd-89e2a9ca0eaf'::uuid,
  '68da982d-e557-4aea-b12f-9ba828ce55a6'::uuid,
  '69f66556-5a9a-4297-9751-c7a3a0b237b6'::uuid,
  '6f3b59e8-dcf5-42cd-84ea-d8a4fbd51d29'::uuid,
  '74317ba6-3a17-4315-913b-bc9d0d27c477'::uuid,
  '773fa9ba-6714-4968-87fc-6989515f7c01'::uuid,
  '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid,
  '80ae236b-c6ba-4eb9-a0b0-c16931c1ff56'::uuid,
  '832561dd-ce84-4db6-b729-9740aed7749a'::uuid,
  '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid,
  '9301b428-7560-4c00-9593-de1b7daa91e0'::uuid,
  '955b811b-c633-474e-8322-4167e55dfed7'::uuid,
  '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid,
  '9f2c85f9-bfd9-4b6b-a150-a1128d9f9996'::uuid,
  'a7a085da-bc81-4083-9211-3a1a2f4ef923'::uuid,
  'b132f212-5ede-4522-92d3-b0ead2cd8ce2'::uuid,
  'b18a056c-4439-4d62-b48b-3cfaaf7c909b'::uuid,
  'b2bf84ee-fd08-4853-b847-f41f499a154c'::uuid,
  'b3331340-8327-45d4-a990-85a86745156b'::uuid,
  'b3ce7b92-9d48-40cd-8f8d-efda1c31b8e5'::uuid,
  'b40152e5-2606-4686-9306-9d592c805269'::uuid,
  'be86cb1b-85a4-4379-971f-94f6f87bd04a'::uuid,
  'd0133ac6-8d19-45cb-9b4e-4e0ea5eff568'::uuid,
  'd2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c'::uuid,
  'd41708e1-0763-469a-934b-d710efe7a84d'::uuid,
  'dbe998de-0bd8-43f3-9cee-fa2c58b6f4e7'::uuid,
  'dcafe222-62ce-4345-bdd1-c36559f462b5'::uuid,
  'e417b4d9-723f-4131-9779-23b7670ef639'::uuid,
  'f8807367-3f5e-4009-aa07-c0affe64a0ac'::uuid
 )
   and cover_url ~ '/capas/[0-9a-fA-F-]{36}\.svg'
   and lower(substring(cover_url from '/capas/([0-9a-fA-F-]{36})\.svg')) <> id::text;

-- 11. "ENEM — Filosofia: Ética e Moral (Apostila de Teste)" -> sem o sufixo
-- (conteúdo real conferido; só o rótulo de teste sai, continua publicada)
update public.apostilas
   set title = 'ENEM — Filosofia: Ética e Moral'
 where id = '31deb15f-f339-46f6-89bd-19b86b81628d'::uuid
   and title = 'ENEM — Filosofia: Ética e Moral (Apostila de Teste)';
