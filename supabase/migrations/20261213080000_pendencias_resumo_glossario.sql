-- Decode Analytics Academy — aplicar pacotes de pendências (Resumo de estudo + Glossário)
-- Gerado em 2026-12-13 a partir de ~/workspace/pendencias-packs/<id>.md (56 apostilas).
-- Aplicado como migration via deploy Supabase/GitHub.
--
-- O que faz: para cada apostila, ACRESCENTA ao final de public.apostilas.content
-- (Markdown, mesmo formato persistido pelo editor) as seções "## Resumo de estudo"
-- e "## Glossário" do pacote, preservando todo o conteúdo existente.
--
-- Guards (idempotente — rodar 2x não duplica):
--   1. Só atualiza se NÃO houver 'glossário' nem 'termos' em apostilas.content
--      (mesmo critério de src/lib/apostila-pendencias.ts / FinalReviewDialog).
--   2. Só atualiza se NÃO houver 'glossário'/'termos' em nenhuma apostila_pages
--      (título ou conteúdo) da apostila — espelha ApostilaPendenciasAudit.tsx.
--   3. Só atualiza se o marcador 'pendencias-pack' ainda não estiver no conteúdo.
-- Sem DELETE, sem mudar published/status/categoria/semestre. content_revision
-- sobe sozinho pelo trigger trg_apostila_content_revision.
-- Apostilas que já têm glossário/termos são simplesmente puladas (0 linhas nelas).
--
-- Materiais: NÃO incluídos de propósito. Um material sem arquivo (file_url null)
-- é invisível para o aluno (ApostilaMaterials/InlineMaterial retorna null sem
-- file_url) e só inflaria a auditoria. Material de verdade = upload do resumo
-- (.md) pela interface, como foi feito em Filosofia e Arduino.


-- Pré-checagem: quantas das 56 ainda estão sem glossário/termos (content + páginas)
select count(*) as apostilas_sem_glossario_antes
from public.apostilas a
where a.id in (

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
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );


-- Preparo para a APS
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A APS (Atividade Prática Supervisionada) é um trabalho acadêmico em grupo que integra teoria e prática: os alunos escolhem um problema, pesquisam referências, desenvolvem uma solução — muitas vezes um sistema, protótipo, relatório técnico ou estudo de caso — e apresentam os resultados para avaliação. Na disciplina de Atividades Práticas Supervisionadas V, o preparo exige mais do que “fazer o trabalho”: é preciso entender o edital ou roteiro da atividade, os critérios de avaliação, os prazos de entrega parcial e final, o formato exigido (relatório, slides, código, vídeo) e as regras de originalidade e citação. Ler o roteiro inteiro antes de começar evita retrabalho, como entregar um sistema sem a documentação pedida ou um relatório fora das normas de formatação.

Um bom preparo segue etapas claras. Primeiro, delimitar o tema e o problema: o que será resolvido, para quem, e qual o escopo viável no tempo disponível. Depois, levantar referências confiáveis — livros, artigos, documentação oficial — e registrar as fontes desde o início, para montar as referências sem correria. Em seguida, dividir tarefas entre os integrantes com responsáveis e prazos internos anteriores ao prazo oficial, deixando margem para testes e revisões. Se houver desenvolvimento de software, definir requisitos, arquitetura, tecnologias e critérios de aceite antes de codar, versionar o código (por exemplo, com Git) e testar cada funcionalidade, registrando evidências como capturas de tela e resultados de testes para anexar ao relatório.

Na reta final, o foco muda para revisão e apresentação: conferir se todos os itens do roteiro foram atendidos, revisar ortografia e formatação, ensaiar a apresentação cronometrando o tempo, preparar respostas para perguntas prováveis da banca sobre escolhas técnicas e limitações, e deixar uma cópia de segurança dos arquivos. Também é importante registrar a participação de cada integrante, pois muitas APS avaliam contribuição individual. Quem se prepara assim transforma a APS de uma entrega corrida em uma demonstração organizada de competências: pesquisa, planejamento, trabalho em equipe, aplicação prática do conteúdo do curso e comunicação técnica — exatamente o que a disciplina pretende desenvolver e avaliar.

## Glossário

**APS** — Atividade Prática Supervisionada: trabalho acadêmico aplicado, geralmente em grupo, com orientação docente e avaliação por critérios definidos.
**Escopo** — Delimitação do que o trabalho vai e não vai abranger, para caber no prazo e nos recursos disponíveis.
**Requisitos** — Descrição do que a solução precisa fazer (funcionais) e de qualidades esperadas, como desempenho e usabilidade (não funcionais).
**Banca** — Professores avaliadores que assistem à apresentação, fazem perguntas e atribuem a nota segundo os critérios do roteiro.
**Versionamento** — Controle das versões dos arquivos e do código, como no Git, permitindo recuperar versões anteriores e trabalhar em equipe sem conflitos.
$pend$ as add) s
where a.id = '04e83672-4ba9-4333-accb-9cf950711f00'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Tecnologias da Informação e Comunicação
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Tecnologias da Informação e Comunicação, ou TIC, são o conjunto de recursos usados para criar, armazenar, processar e transmitir informações: computadores, celulares, redes, internet, softwares, bancos de dados e mídias digitais. No contexto do ENEM, o tema aparece ligado à sociedade contemporânea, ao acesso à informação, à educação a distância, ao trabalho remoto, às redes sociais e aos impactos dessas mudanças na cultura, na política e na economia. Não se trata apenas de conhecer aparelhos, mas de compreender como eles transformam relações sociais e formas de aprender, produzir e se comunicar.

Um eixo importante é a inclusão e a exclusão digital. O acesso à internet de qualidade, a equipamentos e à formação para usá-los de forma crítica ainda é desigual entre regiões, classes sociais e faixas etárias. Sem essa inclusão, parte da população fica fora de serviços públicos digitais, oportunidades de emprego e conteúdos educacionais. Ao mesmo tempo, a hiperconexão traz desafios como desinformação, fake news, bolhas de filtro criadas por algoritmos, exposição da privacidade, cyberbullying e dependência de telas.

Outro eixo é o uso das TIC na educação e no trabalho: plataformas de ensino, videoconferências, armazenamento em nuvem e inteligência artificial ampliam o alcance do conhecimento, mas exigem novas competências, como selecionar fontes confiáveis, proteger dados pessoais e interpretar informações. Para a prova, vale relacionar tecnologia a cidadania: leis como o Marco Civil da Internet e a Lei Geral de Proteção de Dados regulam direitos, deveres e privacidade no ambiente digital. Questões costumam apresentar textos, charges ou dados sobre uso de celular e redes sociais, pedindo que o candidato identifique causas, consequências e propostas de intervenção equilibradas.

## Glossário

**Exclusão digital** — falta de acesso a equipamentos, internet de qualidade ou conhecimentos para usar tecnologias digitais.

**Algoritmo** — conjunto de regras que um sistema usa para selecionar e ordenar conteúdos, como nas redes sociais.

**Fake news** — notícias falsas divulgadas como verdadeiras, geralmente para enganar ou influenciar opiniões.

**Computação em nuvem** — armazenamento e processamento de dados em servidores remotos acessados pela internet.

**LGPD** — Lei Geral de Proteção de Dados, que regula o tratamento de dados pessoais no Brasil.
$pend$ as add) s
where a.id = '0a619145-2d2d-4a46-92d5-044f9d850966'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Construa seu Primeiro App com IA - Santander Open Academy
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Construir o primeiro aplicativo com inteligência artificial significa combinar uma interface simples, uma lógica de negócio clara e um modelo de IA acessado por API, sem precisar treinar um modelo do zero. O caminho típico começa pela definição do problema: o que o app faz, para quem, e qual tarefa a IA executa — responder perguntas, resumir textos, classificar sentimentos, gerar imagens ou recomendar conteúdo. Com o escopo pequeno e bem definido, escolhe-se a stack: por exemplo, uma interface web em HTML, CSS e JavaScript ou um framework como React, um backend em Python ou Node.js para proteger as chaves de acesso, e um provedor de modelo acessado por requisições HTTP.

O coração técnico é a integração com a API do modelo. O app envia um prompt bem construído, recebe a resposta e a exibe de forma tratada. Engenharia de prompt faz diferença prática: dar contexto, definir o papel do assistente, mostrar exemplos do formato esperado e pedir saída estruturada, como JSON, facilita o uso da resposta no código. Também é preciso tratar erros e limites: tempo de espera, falhas de rede, custo por requisição, limite de tokens e respostas inadequadas. A chave da API nunca deve ficar exposta no frontend; ela pertence ao servidor ou a variáveis de ambiente.

Um bom primeiro projeto inclui ainda testes com entradas reais, registro de uso, uma tela de carregamento enquanto a IA responde e uma forma de o usuário corrigir ou repetir a solicitação. Publicar o app em um serviço de hospedagem, mesmo gratuito, fecha o ciclo de aprendizagem: sair do código local para um endereço acessível, coletar feedback e iterar. A lição central é que IA em produto não é só o modelo: é experiência do usuário, custo, latência, segurança dos dados e limites claros do que a ferramenta promete.

## Glossário

**API** — interface que permite a um programa conversar com outro serviço, enviando pedidos e recebendo respostas, como o app pedindo texto ao modelo de IA.
**Prompt** — texto de instrução enviado ao modelo de linguagem, que define a tarefa, o contexto e o formato da resposta esperada.
**Token** — unidade em que o modelo divide o texto para processar; o custo e o limite das requisições costumam ser medidos em tokens.
**Variável de ambiente** — valor de configuração guardado fora do código, usado para proteger segredos como a chave da API.
**Deploy** — publicação do aplicativo em um servidor ou plataforma, tornando-o acessível por um endereço na internet.
$pend$ as add) s
where a.id = '0cef5407-a4da-4830-815d-1538773df963'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Inteligência Artificial Colaborativa e Ambientes de Trabalho Integrados
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A inteligência artificial colaborativa parte de uma mudança de perspectiva: em vez de substituir pessoas, sistemas de IA passam a trabalhar com elas, dividindo tarefas conforme os pontos fortes de cada lado. Máquinas são rápidas em processar grandes volumes, detectar padrões e executar rotinas sem fadiga; humanos contribuem com julgamento, contexto, criatividade, empatia e responsabilidade ética. Esse arranjo é chamado de inteligência aumentada ou humano no circuito (human-in-the-loop), em que a pessoa revisa, corrige e aprova as saídas do modelo, e essas correções retroalimentam o sistema.

Nos ambientes de trabalho integrados, essa colaboração aparece em assistentes que resumem reuniões e geram atas, copilotos de programação que sugerem código dentro do editor, ferramentas de atendimento que propõem respostas para o agente humano aprovar, e plataformas de gestão que cruzam documentos, e-mails, planilhas e chamados para responder perguntas em linguagem natural. A integração técnica depende de APIs, conectores com suítes como Microsoft 365 e Google Workspace, busca semântica sobre a base interna da empresa (RAG) e agentes capazes de executar ações encadeadas — consultar um sistema, montar um relatório, agendar uma reunião — sob permissões controladas.

Os ganhos relatados incluem redução de tarefas repetitivas, aceleração de rascunhos e análises e democratização do acesso a dados. Os riscos são igualmente concretos: alucinações apresentadas com confiança, vazamento de informações sensíveis ao colar dados em ferramentas externas, viés nas recomendações, dependência excessiva que atrofia habilidades e indefinição sobre quem responde por um erro. Por isso, organizações maduras adotam governança: classificação de dados, revisão humana obrigatória em decisões críticas, registro de auditoria das ações do agente, treinamento das equipes e métricas de qualidade. O profissional valorizado nesse cenário não é quem compete com a máquina, mas quem sabe formular boas instruções, verificar resultados, integrar ferramentas ao fluxo da equipe e redesenhar processos para que pessoas e IA produzam juntos mais do que produziriam separados.

## Glossário

**Human-in-the-loop** — desenho de sistema em que uma pessoa revisa e aprova as decisões da IA antes de elas produzirem efeito.
**Copiloto de IA** — assistente integrado a uma ferramenta de trabalho que sugere textos, código ou ações em tempo real para o usuário aceitar ou ajustar.
**RAG (geração aumentada por recuperação)** — técnica em que o modelo busca trechos em documentos da empresa antes de responder, reduzindo invenções e usando dados internos.
**Agente de IA** — sistema que planeja e executa uma sequência de ações em outras ferramentas para cumprir um objetivo, e não apenas responde texto.
**Alucinação** — resposta plausível, mas falsa, gerada pelo modelo; exige verificação humana, sobretudo em dados e citações.
$pend$ as add) s
where a.id = '0e7d1175-2a9f-47f5-a35a-b451805da0d1'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Simulado ENEM — Ciências da Natureza
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A prova de Ciências da Natureza do ENEM reúne 45 questões de Biologia, Química e Física, com forte caráter interdisciplinar e contextualizado: o enunciado apresenta uma situação do cotidiano, um experimento, um gráfico ou uma tecnologia, e a resposta exige aplicar o conceito, não apenas reconhecê-lo. Em Biologia, os temas mais recorrentes são ecologia (cadeias e teias alimentares, ciclos biogeoquímicos, impactos ambientais e conservação), genética e evolução (leis de Mendel, herança ligada ao sexo, seleção natural e especiação), fisiologia humana (sistemas nervoso, endócrino, imunológico e cardiovascular), citologia e bioquímica (respiração celular, fotossíntese, DNA, RNA e síntese de proteínas) e saúde pública, como vacinas, epidemias e saneamento.

Em Química, dominam química ambiental e estequiometria: cálculo de massa, mol e rendimento, soluções e concentração, pH e equilíbrio químico, termoquímica, eletroquímica com pilhas e eletrólise, funções orgânicas, isomeria e reações de combustão, além de separação de misturas e tratamento de água. Em Física, caem com frequência mecânica (cinemática, leis de Newton, trabalho, energia e quantidade de movimento), eletricidade (circuitos, potência, consumo de energia em kWh e associação de resistores), ondulatória (frequência, comprimento de onda, som e luz), óptica, termologia e calorimetria, e noções de física moderna e radioatividade.

A estratégia no simulado é treinar em condições reais: tempo controlado, sem consulta, marcando questões duvidas para revisão posterior. Como a correção usa a Teoria de Resposta ao Item, acertar questões fáceis e médias com consistência vale mais do que chutar as difíceis, e padrões incoerentes de acerto são penalizados. Depois de corrigir, classifique cada erro como falta de conteúdo, interpretação ou cálculo, e monte um plano de revisão dirigido: refazer questões semelhantes, revisar a teoria pontual e registrar fórmulas e relações mais usadas, como v = λf, P = U·i e Q = m·c·ΔT. Simulado bom não é só nota; é diagnóstico para a próxima semana de estudo.

## Glossário

**Estequiometria** — cálculo das quantidades de reagentes e produtos em uma reação química a partir de sua equação balanceada.

**Seleção natural** — mecanismo evolutivo em que indivíduos com características vantajosas sobrevivem e se reproduzem mais.

**Potência elétrica** — taxa de consumo ou fornecimento de energia elétrica, calculada por P = U·i e medida em watts.

**pH** — escala que indica a acidez ou basicidade de uma solução, de 0 a 14, sendo 7 o valor neutro.

**Teoria de Resposta ao Item (TRI)** — método de correção do ENEM que considera a dificuldade das questões e a coerência do padrão de acertos.
$pend$ as add) s
where a.id = '0ff15f7c-e70c-46ba-b58a-761a7ededd51'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Arduino: Carrinho Seguidor de Linha — Curso Completo
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O carrinho seguidor de linha é o projeto clássico de introdução à robótica com Arduino porque reúne, num único robô, eletrônica, programação e controle. A ideia é simples: uma pista com uma faixa escura sobre fundo claro (ou o contrário) e um robô que detecta essa faixa e corrige sua trajetória continuamente para permanecer sobre ela. Para isso, o chassi leva dois motores DC com rodas, uma roda boba de apoio, uma ponte H para controlar os motores, baterias e um conjunto de sensores infravermelhos apontados para o chão, geralmente o módulo TCRT5000 ou sensores do tipo QRE1113.

O sensor infravermelho emite luz e mede quanto dela é refletido de volta: superfícies claras refletem muito, superfícies escuras absorvem e refletem pouco. Lendo esses valores pelas portas analógicas ou digitais do Arduino, o programa sabe se cada sensor está sobre a linha ou fora dela. Na versão mais simples, com dois sensores, a lógica é direta: se o sensor esquerdo detecta a linha, o carrinho vira para a esquerda reduzindo ou parando o motor daquele lado; se é o direito, vira para a direita; se nenhum detecta, segue em frente; se ambos detectam, trata-se de cruzamento ou fim de pista, conforme a regra definida. A ponte H, como o módulo L298N ou o TB6612FNG, permite controlar sentido e velocidade dos motores, usando sinais PWM nas entradas de enable para variar a potência.

A evolução natural do projeto é trocar a lógica liga-desliga por controle proporcional ou PID. Com uma fileira de cinco ou mais sensores, calcula-se a posição da linha em relação ao centro do robô e ajusta-se a diferença de velocidade entre as rodas de forma proporcional ao erro, o que produz curvas suaves e permite andar muito mais rápido sem perder a pista. Calibrar os sensores para a iluminação do ambiente, posicioná-los na altura correta do chão, garantir alimentação estável separando a lógica dos motores e testar em pista com curvas de raios variados são os cuidados que separam um carrinho que completa o circuito de um que sai da linha na primeira curva. É, por isso, a porta de entrada perfeita para competições de robótica e para conceitos de sistemas de controle.

## Glossário

**Sensor infravermelho (TCRT5000)** — Componente que emite luz infravermelha e mede a reflexão do chão, permitindo distinguir a linha escura do fundo claro.

**Ponte H** — Circuito, como o módulo L298N, que controla sentido de rotação e velocidade dos motores DC a partir dos sinais do Arduino.

**PWM** — Modulação por largura de pulso: técnica de ligar e desligar um sinal rapidamente para simular tensão menor e controlar a velocidade do motor.

**Controle PID** — Método que ajusta a correção do robô combinando o erro atual, o acumulado e a variação do erro, para seguir a linha com suavidade e rapidez.

**Calibração** — Ajuste dos limiares de leitura dos sensores às condições reais de luz e da pista, para que a detecção da linha seja confiável.
$pend$ as add) s
where a.id = '13e22079-e945-4eb5-8456-308e4f6ccd1a'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Sistemas Operacionais: Da Estrutura ao Monitoramento de Performance
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O sistema operacional é a camada de software que gerencia o hardware e oferece serviços aos programas: criar processos, alocar memória, acessar arquivos e dispositivos e proteger um programa do outro. Seu núcleo, o kernel, roda em modo privilegiado e atende pedidos das aplicações por chamadas de sistema (system calls), como abrir um arquivo ou criar um processo. Arquiteturas variam: kernels monolíticos, como o Linux, concentram serviços no núcleo em busca de desempenho; microkernels mantêm no núcleo apenas o essencial e rodam serviços em espaço de usuário, ganhando modularidade; sistemas híbridos, como o Windows, combinam as abordagens.

Processo é um programa em execução, com seu espaço de endereçamento; thread é um fluxo de execução dentro do processo, compartilhando memória com as demais, o que facilita comunicação, mas exige sincronização com mutexes e semáforos para evitar condições de corrida. O escalonador decide qual processo usa a CPU, com algoritmos como FIFO, SJF, Round Robin por fatias de tempo (quantum) e filas multinível com prioridades, buscando vazão, baixa latência e justiça. Na memória, paginação divide o espaço virtual em páginas mapeadas para quadros físicos por tabelas de páginas, com TLB acelerando traduções; quando falta memória, algoritmos de substituição como LRU escolhem páginas para sair, e o excesso de trocas gera thrashing, em que o sistema passa mais tempo paginando do que executando.

Sistemas de arquivos organizam dados em diretórios, inodes e blocos, com journaling para recuperar consistência após falhas. Deadlock ocorre quando processos esperam circularmente por recursos, exigindo as quatro condições de Coffman: exclusão mútua, posse e espera, não preempção e espera circular. Monitorar performance fecha o ciclo: uso de CPU, load average, memória livre e swap, espera de E/S (iowait), taxa de faltas de página e throughput de disco e rede, observados com ferramentas como top, vmstat, iostat e perf no Linux ou o Monitor de Recursos no Windows. Interpretar esses indicadores distingue gargalo de CPU, de memória ou de disco antes de qualquer otimização.

## Glossário

**Kernel** — núcleo do sistema operacional, que roda com privilégios e gerencia CPU, memória e dispositivos.

**Escalonamento** — decisão de qual processo ou thread usa a CPU em cada momento e por quanto tempo.

**Paginação** — divisão da memória virtual em páginas mapeadas para a memória física, isolando processos entre si.

**Deadlock** — impasse em que processos esperam uns pelos outros por recursos e nenhum consegue avançar.

**Thrashing** — degradação grave de desempenho causada por trocas excessivas de páginas entre memória e disco.
$pend$ as add) s
where a.id = '164f8684-f4b5-4d40-a6ff-b048eed9640d'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Física
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A Física no ENEM, dentro de Ciências da Natureza, valoriza a interpretação de fenômenos do cotidiano e a aplicação de conceitos a tecnologia, energia, transporte e meio ambiente, mais do que contas longas. Os conteúdos mais frequentes são cinemática, dinâmica, trabalho e energia, quantidade de movimento, hidrostática, termologia, óptica, ondulatória, eletricidade e magnetismo, com presença crescente de física moderna em questões conceituais sobre efeito fotoelétrico, espectro eletromagnético e radiações.

Em mecânica, domine velocidade média, movimento uniformemente variado, leis de Newton, força de atrito, plano inclinado, energia cinética e potencial, conservação de energia e colisões. Em termologia, caem escalas termométricas, dilatação, calorimetria, mudanças de estado, propagação de calor e leis da termodinâmica aplicadas a máquinas térmicas e geladeiras. Óptica cobra reflexão, refração, lentes, espelhos e formação de imagens; ondulatória, frequência, período, comprimento de onda, velocidade de propagação, som, efeito Doppler e fenômenos como interferência e difração, muito usados em questões sobre instrumentos, ultrassom e telecomunicações.

Eletricidade costuma ser o bloco mais pesado: corrente, tensão, resistência, lei de Ohm, potência elétrica, consumo em kWh, associação de resistores em série e paralelo, circuitos residenciais, fusíveis e disjuntores. Magnetismo aparece em ímãs, campo magnético, força sobre cargas e indução eletromagnética, base de geradores e transformadores. A estratégia é treinar leitura de gráficos (posição × tempo, velocidade × tempo, tensão × corrente), conferir unidades no Sistema Internacional e estimar ordens de grandeza para eliminar alternativas absurdas. Resolver provas anteriores comentadas, anotando o conceito por trás de cada erro, rende mais que decorar fórmulas sem saber quando usá-las.

## Glossário

**Velocidade média** — razão entre o deslocamento de um corpo e o intervalo de tempo gasto para percorrê-lo.
**Energia cinética** — energia associada ao movimento de um corpo, proporcional à sua massa e ao quadrado da velocidade.
**Lei de Ohm** — relação em que a tensão é igual ao produto da resistência pela corrente elétrica em um resistor.
**Frequência** — número de oscilações ou ciclos de uma onda por segundo, medida em hertz (Hz).
**Indução eletromagnética** — geração de corrente elétrica a partir da variação de um campo magnético, princípio dos geradores.
$pend$ as add) s
where a.id = '18865c93-6327-4188-a957-67820d39937f'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Gestão De Projetos Eleboração de Orçamentos
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Elaborar o orçamento de um projeto é traduzir escopo, prazo e recursos em números confiáveis, de modo que a organização saiba quanto custará entregar o resultado prometido e possa decidir se vale a pena executá-lo. O processo começa antes da planilha: é preciso decompor o trabalho na Estrutura Analítica do Projeto (EAP), listando entregas e pacotes de trabalho, porque só se orça bem aquilo que foi bem definido. Escopo vago gera orçamento vago, e é dessa imprecisão que nascem os estouros mais comuns.

Com os pacotes definidos, estimam-se os custos de cada um: mão de obra (horas multiplicadas pelo custo-hora, incluindo encargos), materiais, equipamentos, serviços de terceiros, deslocamentos, licenças e infraestrutura. As técnicas de estimativa variam conforme a maturidade do projeto. A estimativa análoga usa projetos semelhantes anteriores e serve para fases iniciais. A paramétrica aplica relações estatísticas, como custo por metro quadrado ou por ponto de função. A estimativa bottom-up, mais precisa, soma o custo detalhado de cada atividade e é a base do orçamento definitivo. Para lidar com incerteza, usa-se ainda a estimativa de três pontos, combinando cenários otimista, provável e pessimista.

Somados os custos das atividades, obtém-se a linha de base de custos, à qual se acrescentam reservas: a reserva de contingência cobre riscos conhecidos e identificados no plano de riscos, enquanto a reserva gerencial, controlada pela alta gestão, cobre imprevistos desconhecidos. O total forma o orçamento do projeto, que deve ser distribuído ao longo do cronograma, gerando a curva de desembolso previsto. Durante a execução, o controle compara o planejado com o realizado por meio do gerenciamento do valor agregado, que cruza custo, prazo e avanço físico para revelar desvios cedo. Um bom orçamento, portanto, não é um número único: é um documento vivo, com premissas explícitas, margem para riscos e acompanhamento contínuo, que protege tanto quem executa quanto quem paga pelo projeto.

## Glossário

**EAP (Estrutura Analítica do Projeto)** — Decomposição hierárquica de todo o trabalho do projeto em entregas e pacotes menores, base para estimar custos e prazos.

**Estimativa bottom-up** — Técnica que calcula o custo de cada atividade detalhadamente e soma os valores, gerando a estimativa mais precisa do projeto.

**Linha de base de custos** — Orçamento aprovado e distribuído no tempo, usado como referência para medir desvios durante a execução.

**Reserva de contingência** — Valor acrescentado ao orçamento para cobrir riscos conhecidos e identificados, que podem ou não se concretizar.

**Valor agregado** — Método de controle que compara custo realizado, custo planejado e avanço físico para indicar se o projeto está dentro do orçamento e do prazo.
$pend$ as add) s
where a.id = '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Do zero ao Multiplayer unity
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Do zero ao Multiplayer Unity percorre o caminho de um jogo local até uma partida em rede, no contexto das Atividades Práticas Supervisionadas V. A base é dominar a cena, GameObjects e componentes, scripts em C# com Update e FixedUpdate, entrada do jogador, física e prefabs reutilizáveis. Sem essa estrutura limpa, o multiplayer apenas amplifica a bagunça: cada objeto que precisa existir para todos os jogadores deve ser pensado como entidade sincronizada desde o início.

O salto conceitual é trocar a ideia de um único jogo pela de várias cópias do jogo conversando. Arquiteturas comuns são cliente-servidor, com um servidor autoritativo que valida movimentos e evita trapaças, e peer-to-peer ou host, em que um dos jogadores hospeda a partida, mais simples e barato, mas dependente da conexão e da honestidade do anfitrião. Na Unity, soluções como Netcode for GameObjects e Mirror oferecem NetworkManager, spawn de objetos em rede, NetworkBehaviour e variáveis sincronizadas.

Os problemas práticos aparecem rápido: latência faz o personagem remoto andar aos saltos, exigindo interpolação e extrapolação; o dono do objeto deve enviar apenas mudanças relevantes, usando RPCs para eventos pontuais e variáveis de rede para estado contínuo; autoridade define quem pode alterar vida, posição e pontuação. Também entram lobby, matchmaking, reconexão, sincronização de animações e testes com duas instâncias do jogo ao mesmo tempo. O projeto fecha com build, hospedagem do servidor dedicado quando aplicável e registro das decisões de arquitetura, mostrando que multiplayer não é um botão da engine, e sim um conjunto de escolhas sobre estado, tempo e confiança entre máquinas.

## Glossário

**Servidor autoritativo** — servidor que detém a verdade do jogo e valida as ações dos clientes, reduzindo trapaças e divergências.

**RPC** — chamada de procedimento remoto: função executada em outra máquina pela rede, usada para eventos como atirar ou pular.

**Interpolação** — suavização do movimento de objetos remotos entre posições recebidas, escondendo saltos causados pela latência.

**Prefab de rede** — modelo de objeto registrado para ser criado e sincronizado em todos os clientes quando aparece na partida.

**Latência (ping)** — tempo que um pacote leva para ir do cliente ao servidor e voltar; quanto maior, maior o atraso percebido.
$pend$ as add) s
where a.id = '1bac6248-fab4-4c5c-a915-d65fc7feaa36'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Fundamentos de Processamento de Imagens Digitais
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Uma imagem digital é uma função bidimensional f(x, y) amostrada em uma grade discreta: cada posição (x, y) guarda um valor de intensidade, o pixel. Em imagens em tons de cinza de 8 bits, esse valor vai de 0 (preto) a 255 (branco); em imagens coloridas RGB, há três canais independentes, um para cada cor primária da luz. Dois processos transformam a cena contínua do mundo real nessa matriz: a amostragem, que decide quantos pixels teremos (a resolução espacial), e a quantização, que decide quantos níveis de intensidade cada pixel pode assumir. Amostragem pobre gera serrilhado nas bordas; quantização pobre gera faixas visíveis em degradês, efeito chamado de falso contorno.

A partir dessa representação, o processamento se organiza em níveis. No nível baixo, trabalham-se operações sobre pixels: realce de contraste por equalização de histograma, que redistribui as intensidades para aproveitar melhor a faixa disponível; transformações pontuais, como negativo, logaritmo e correção gama, que mapeiam cada intensidade de entrada em uma de saída; e filtragem espacial, em que uma máscara (kernel) desliza sobre a imagem combinando vizinhos — filtros de média e gaussiano suavizam e reduzem ruído, enquanto o filtro da mediana preserva bordas ao remover ruído sal-e-pimenta, e operadores como Sobel e Laplaciano destacam bordas medindo variações bruscas de intensidade.

No domínio da frequência, a transformada de Fourier decompõe a imagem em senoides de diferentes frequências: regiões suaves concentram energia nas baixas frequências e detalhes finos e ruído, nas altas. Filtrar nesse domínio permite atenuar ou reforçar faixas específicas. Já a morfologia matemática opera sobre formas, com erosão, dilatação, abertura e fechamento, úteis para limpar objetos binários. Por fim, segmentação separa objetos do fundo — por limiarização (como o método de Otsu), crescimento de regiões ou detecção de contornos — preparando a imagem para extração de características e reconhecimento, que são a ponte para a visão computacional.

## Glossário

**Pixel** — menor elemento de uma imagem digital; guarda o valor de intensidade (ou cor) de um ponto da grade.
**Amostragem** — processo de discretizar as coordenadas da imagem, definindo sua resolução espacial em linhas e colunas.
**Quantização** — processo de discretizar os valores de intensidade, definindo quantos tons cada pixel pode representar.
**Histograma** — gráfico que conta quantos pixels possuem cada nível de intensidade; revela brilho, contraste e sub ou superexposição.
**Kernel (máscara)** — pequena matriz de pesos aplicada sobre a vizinhança de cada pixel na filtragem espacial, como no desfoque ou na detecção de bordas.
$pend$ as add) s
where a.id = '244d7b3f-f4eb-492c-8e12-12c87b8f6e17'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Computação Gráfica: Fundamentos, Pipeline e Tecnologias Modernas
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Computação gráfica é a área que cria, transforma e exibe imagens por computador, unindo matemática, geometria, física da luz e programação de hardware. Uma cena 3D é descrita por vértices, arestas e faces, geralmente triângulos, organizados em malhas (meshes). Sobre esses objetos aplicam-se transformações geométricas com matrizes homogêneas: translação, rotação, escala e cisalhamento, combinadas em uma única matriz para posicionar cada modelo no mundo.

O pipeline gráfico clássico transforma essa descrição até virar pixels. Primeiro, o vertex shader processa cada vértice, aplicando as matrizes model, view e projection — o famoso MVP — que levam o ponto do espaço do objeto ao espaço da câmera e depois ao espaço de recorte, com projeção perspectiva que simula objetos distantes menores. Em seguida ocorre a montagem de primitivas, o clipping que descarta o que está fora do volume de visão, a divisão perspectiva e a transformação para coordenadas de tela (viewport). A rasterização descobre quais pixels cada triângulo cobre e interpola atributos como cor, normal e coordenadas de textura. O fragment shader calcula a cor final de cada fragmento, aplicando iluminação, texturas e efeitos; por fim, testes de profundidade (z-buffer), stencil e blending decidem o que aparece no framebuffer.

Modelos de iluminação vão do simples Phong, com componentes ambiente, difusa e especular, ao PBR (physically based rendering), que usa rugosidade, metalicidade e conservação de energia para materiais realistas. Texturas, normal maps e mipmaps detalham superfícies sem custo geométrico alto. APIs como OpenGL, Vulkan, DirectX e Metal expõem a GPU; WebGL e WebGPU levam isso ao navegador. Tecnologias modernas incluem ray tracing em tempo real, que simula raios de luz para reflexos e sombras precisos, DLSS/FSR com reconstrução de imagem por IA, realidade virtual e aumentada e renderização neural. Entender o pipeline permite otimizar: reduzir draw calls, reutilizar buffers e escolher onde cada cálculo deve acontecer.

## Glossário

**Pipeline gráfico** — sequência de etapas que transforma vértices 3D em pixels na tela, do vertex shader ao framebuffer.

**Shader** — programa executado na GPU; o de vértice posiciona pontos e o de fragmento calcula a cor de cada pixel.

**Rasterização** — conversão de triângulos geométricos nos pixels que eles cobrem, interpolando seus atributos.

**Z-buffer** — memória que guarda a profundidade de cada pixel para decidir qual objeto está na frente.

**PBR** — renderização fisicamente baseada, que simula materiais com rugosidade e metalicidade de forma realista.
$pend$ as add) s
where a.id = '2e8246b3-1cf1-4381-8794-717557e8b8c6'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Arquitetura de Computadores e Desempenho de CPU: MIPS, CPI e Frequência
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Avaliar o desempenho de uma CPU exige mais do que olhar a frequência do relógio. O tempo de execução de um programa depende de três fatores combinados: o número de instruções executadas, o número médio de ciclos por instrução, chamado CPI, e a duração de cada ciclo, que é o inverso da frequência. A relação central é: tempo de CPU = número de instruções × CPI × tempo de ciclo, ou, de forma equivalente, instruções × CPI ÷ frequência. Assim, um processador com clock maior nem sempre é mais rápido se ele precisar de muitos mais ciclos para executar o mesmo trabalho ou se o programa usar instruções menos eficientes naquela arquitetura.

O CPI varia conforme o tipo de instrução e o comportamento da memória. Instruções aritméticas simples podem executar em um ciclo em um pipeline ideal, enquanto acessos à memória que erram a cache geram esperas longas e elevam o CPI médio. Por isso, melhorias como caches maiores, pipeline bem projetado, previsão de desvios e execução fora de ordem reduzem o CPI efetivo, mesmo sem aumentar a frequência. Já aumentar a frequência reduz o tempo de ciclo, mas eleva consumo de energia e aquecimento, impondo limites físicos.

O MIPS, milhões de instruções por segundo, é calculado dividindo a frequência pelo CPI e por um milhão. Ele é útil como estimativa rápida, mas pode enganar na comparação entre arquiteturas diferentes, porque uma instrução complexa de um processador pode equivaler a várias instruções simples de outro. Para comparar com justiça, o ideal é medir o tempo real de execução do mesmo programa, com os mesmos dados, usando benchmarks representativos. Em exercícios, o cuidado principal é converter unidades corretamente, como GHz para ciclos por segundo e nanossegundos para segundos, antes de aplicar as fórmulas.

## Glossário

**CPI** — ciclos por instrução; número médio de ciclos de relógio necessários para executar cada instrução.

**Frequência** — número de ciclos do relógio por segundo, medido em hertz, como gigahertz (GHz).

**MIPS** — milhões de instruções por segundo, medida estimada da velocidade de execução de um processador.

**Tempo de ciclo** — duração de um ciclo de relógio, calculada como o inverso da frequência.

**Pipeline** — técnica que divide a execução das instruções em etapas sobrepostas para aumentar a vazão da CPU.
$pend$ as add) s
where a.id = '2f3019d1-2ce9-4fa7-9e54-5d0f7c605915'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- resumo NP2 Autômatos
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Linguagens Formais e Autômatos estuda modelos matemáticos de computação e as linguagens que eles reconhecem, organizados pela hierarquia de Chomsky. Na base estão as linguagens regulares, reconhecidas por autômatos finitos e descritas por expressões regulares. Um autômato finito determinístico (AFD) é definido por estados, alfabeto, função de transição, estado inicial e estados de aceitação; para cada estado e símbolo existe exatamente uma transição. No autômato finito não determinístico (AFN), pode haver várias transições — ou nenhuma — para o mesmo símbolo, inclusive transições vazias (ε). Apesar da aparente diferença, AFN e AFD têm o mesmo poder: todo AFN pode ser convertido em AFD equivalente pela construção de subconjuntos, em que cada estado do AFD corresponde a um conjunto de estados do AFN. Também é possível minimizar um AFD, fundindo estados equivalentes, o que costuma cair em prova com a tabela de distinguibilidade ou o método de partição.

Acima das regulares estão as linguagens livres de contexto, geradas por gramáticas livres de contexto (GLC) e reconhecidas por autômatos com pilha (AP), que acrescentam uma pilha como memória. É esse modelo que reconhece linguagens como aⁿbⁿ e expressões com parênteses balanceados, impossíveis para um autômato finito. A forma normal de Chomsky, em que produções são do tipo A → BC ou A → a, prepara a gramática para algoritmos como o CYK, que decide se uma palavra pertence à linguagem. Já as linguagens sensíveis ao contexto e as recursivamente enumeráveis são reconhecidas por máquinas de Turing, o modelo mais poderoso, com fita ilimitada de leitura e escrita.

Para a NP2, os exercícios típicos pedem: construir AFD/AFN para uma linguagem descrita em palavras, converter AFN em AFD, escrever expressão regular equivalente, provar que uma linguagem não é regular usando o lema do bombeamento, montar GLC e autômato com pilha, e classificar linguagens na hierarquia. O método seguro é sempre começar definindo o alfabeto e testando palavras que pertencem e que não pertencem à linguagem, conferindo o autômato com exemplos antes de entregar. Entender as equivalências — expressão regular ↔ AFN ↔ AFD, e GLC ↔ autômato com pilha — é o fio condutor da disciplina e o que mais rende pontos na prova.

## Glossário

**Autômato finito determinístico (AFD)** — Máquina com número finito de estados em que cada símbolo lido leva a exatamente um próximo estado.
**Expressão regular** — Notação com união, concatenação e fecho de Kleene (*) que descreve uma linguagem regular.
**Lema do bombeamento** — Ferramenta para provar que uma linguagem não é regular, mostrando que palavras longas não podem ser “bombeadas” sem sair da linguagem.
**Gramática livre de contexto (GLC)** — Gramática em que cada produção tem um único não terminal do lado esquerdo, gerando linguagens reconhecidas por autômato com pilha.
**Hierarquia de Chomsky** — Classificação das linguagens em regulares, livres de contexto, sensíveis ao contexto e recursivamente enumeráveis, da menos para a mais poderosa.
$pend$ as add) s
where a.id = '2f7f7d06-7e6a-4fc4-841f-73a734dec26e'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Fundamentos de Redes de Computadores: Da Comutacao ao Roteamento Profissional
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Fundamentos de Redes de Computadores constrói a visão em camadas que organiza todo o assunto: modelos OSI e TCP/IP separam aplicação, transporte, rede, enlace e meio físico, e cada camada encapsula os dados da superior com seu próprio cabeçalho. Na base estão sinais, meios guiados e sem fio, codificação e a diferença entre comutação de circuitos, que reserva caminho, e comutação de pacotes, que divide a mensagem e compartilha enlaces estatisticamente, fundamento da internet.

Na camada de enlace, switches aprendem endereços MAC, montam tabela de comutação, evitam loops com Spanning Tree e segmentam domínios com VLANs; protocolos como Ethernet e Wi-Fi tratam acesso ao meio, detecção de erros e retransmissão local. Na camada de rede, o IP endereça hosts e redes com máscaras e CIDR, e roteadores encaminham pacotes consultando tabelas montadas por rotas estáticas ou protocolos dinâmicos: RIP por vetor de distância, OSPF por estado de enlace dentro de um sistema autônomo e BGP entre sistemas autônomos, decidindo por políticas além de custo. NAT traduz endereços privados, DHCP distribui configuração automaticamente e ICMP reporta erros e sustenta ping e traceroute.

No transporte, TCP oferece fluxo confiável, ordenado, com controle de congestionamento e janela deslizante, enquanto UDP entrega datagramas leves para voz, vídeo e consultas DNS. Acima, DNS resolve nomes, HTTP e HTTPS carregam a web, e TLS protege confidencialidade e integridade. O roteamento profissional amarra tudo com subnetting bem planejado, redundância, qualidade de serviço, monitoramento e diagnóstico por camadas: isolar se a falha é física, de enlace, de endereçamento ou de aplicação é a habilidade que separa tentativa e erro de troubleshooting metódico.

## Glossário

**Comutação de pacotes** — divisão da mensagem em pacotes que viajam de forma independente e compartilham os enlaces, base da internet.

**CIDR** — notação que indica quantos bits do endereço IP identificam a rede, como /24, permitindo sub-redes de tamanhos variados.

**OSPF** — protocolo de roteamento interno que calcula o caminho mais curto a partir do mapa completo dos enlaces da rede.

**BGP** — protocolo que troca rotas entre sistemas autônomos na internet, decidindo também por políticas comerciais e administrativas.

**NAT** — tradução de endereços privados para um endereço público, permitindo vários dispositivos compartilharem uma conexão.
$pend$ as add) s
where a.id = '2fa4d282-6ebd-4612-aaf4-110392275f71'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Matemática e suas Tecnologias
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A prova de Matemática e suas Tecnologias do ENEM tem 45 questões e não cobra memorização isolada de fórmulas, mas a capacidade de interpretar situações reais, modelar problemas e escolher a ferramenta matemática adequada. Grande parte das questões apresenta textos, tabelas, gráficos, mapas, propagandas ou situações de consumo, trabalho, meio ambiente e tecnologia. Por isso, o primeiro passo é sempre identificar o que está sendo pedido, quais dados são relevantes e quais são apenas contexto.

Os conteúdos mais frequentes são razão e proporção, porcentagem, regra de três, matemática financeira (juros simples e compostos, descontos e acréscimos), estatística (média, mediana, moda, desvio e leitura de gráficos), probabilidade e análise combinatória. Em funções, aparecem função afim e quadrática, exponencial e logarítmica, quase sempre ligadas a crescimento populacional, decaimento, custo de produção ou tarifas com parte fixa e parte variável. Geometria plana e espacial surge em cálculo de áreas, volumes, semelhança de triângulos, teorema de Pitágoras, trigonometria no triângulo retângulo e planificações de sólidos como prismas, cilindros, cones e esferas.

A estratégia de estudo deve priorizar resolução comentada de provas anteriores, treinando eliminação de alternativas, estimativa e cálculo aproximado para ganhar tempo. Como a correção usa a Teoria de Resposta ao Item (TRI), acertar as questões fáceis e médias com coerência vale mais do que chutar acertos isolados em questões difíceis. Vale revisar unidades de medida e conversões, escala em mapas e plantas, e notação científica, temas simples que derrubam muitos candidatos por descuido. Por fim, organize um caderno de erros: anote se errou por interpretação, conta ou conceito, pois cada tipo de erro pede um treino diferente na reta final.

## Glossário

**TRI (Teoria de Resposta ao Item)** — método de correção do ENEM que considera a dificuldade das questões e a coerência das respostas, e não apenas o número de acertos.
**Razão e proporção** — comparação entre duas grandezas e igualdade entre razões, usada em escala, velocidade, densidade e regra de três.
**Função afim** — função do tipo f(x) = ax + b, cujo gráfico é uma reta; modela tarifas com valor fixo mais valor por unidade.
**Mediana** — valor central de um conjunto ordenado de dados; metade dos valores fica abaixo dela e metade acima.
**Probabilidade** — medida da chance de um evento ocorrer, calculada pela razão entre casos favoráveis e casos possíveis.
$pend$ as add) s
where a.id = '2fd37616-ceb7-46a7-9fde-8e6032c47372'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- ENEM — Filosofia: Ética e Moral (Apostila de Teste)
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Ética e moral são termos próximos, mas a filosofia os distingue. A moral é o conjunto de normas, costumes e valores que orientam o comportamento de uma sociedade em determinada época: o que se considera certo ou errado, permitido ou proibido, no convívio cotidiano. A ética, por sua vez, é a reflexão crítica sobre essa moral: ela pergunta por que determinada norma existe, se ela é justa, se deve ser mantida ou transformada. Em resumo, a moral prescreve condutas; a ética examina os fundamentos dessas prescrições. Essa diferença é cobrada com frequência no ENEM, geralmente em questões que apresentam situações concretas e pedem o conceito ou o pensador correspondente.

Ao longo da história, diferentes respostas foram dadas ao problema do agir correto. Na Antiguidade, Aristóteles defendia a ética das virtudes: a felicidade (eudaimonia) é alcançada pelo hábito de agir com equilíbrio, buscando o meio-termo entre excessos, como a coragem entre a covardia e a temeridade. Na modernidade, Immanuel Kant formulou o imperativo categórico: devemos agir apenas segundo máximas que possamos querer que se tornem lei universal, tratando cada pessoa sempre como fim em si mesma, nunca apenas como meio; para Kant, o valor moral está na intenção e no dever, não nas consequências. Já o utilitarismo de Jeremy Bentham e John Stuart Mill avalia a ação pelos seus resultados: é correta a conduta que produz a maior felicidade para o maior número de pessoas.

No ENEM, esses autores aparecem aplicados a temas como bioética, direitos humanos, meio ambiente, tecnologia e justiça social. Saber relacionar, por exemplo, a dignidade humana kantiana com debates sobre experimentos científicos, ou o utilitarismo com políticas públicas de saúde, é mais importante do que decorar definições. Também vale dominar conceitos vizinhos, como liberdade, responsabilidade, consciência moral e relativismo, que questiona a existência de valores universais. O treino ideal combina leitura dos trechos clássicos com resolução de questões comentadas, identificando em cada enunciado qual critério de julgamento está em jogo: a virtude, o dever ou a consequência.

## Glossário

**Moral** — Conjunto de normas e costumes de uma sociedade que define o que é considerado certo ou errado no comportamento cotidiano.

**Ética** — Reflexão filosófica e crítica sobre a moral, que investiga os fundamentos, a justiça e a validade das normas de conduta.

**Imperativo categórico** — Princípio de Kant segundo o qual só devemos agir por regras que possam valer como lei universal para todas as pessoas.

**Utilitarismo** — Corrente de Bentham e Mill que julga uma ação pelas suas consequências, considerando correta a que gera maior bem-estar para o maior número.

**Eudaimonia** — Termo grego usado por Aristóteles para a felicidade plena e realização humana, alcançada pela prática habitual das virtudes.
$pend$ as add) s
where a.id = '31deb15f-f339-46f6-89bd-19b86b81628d'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Sociologia
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A Sociologia para o ENEM estuda como a sociedade se organiza, como as pessoas se relacionam e como instituições como família, escola, Estado, trabalho e mídia moldam comportamentos e desigualdades. Não basta decorar nomes: é preciso reconhecer o olhar de cada autor clássico diante de um problema atual. Émile Durkheim entende os fatos sociais como maneiras de agir, pensar e sentir exteriores ao indivíduo e dotadas de poder coercitivo, como leis, costumes e normas morais. Para ele, a coesão pode ser mecânica, baseada na semelhança em sociedades tradicionais, ou orgânica, baseada na interdependência das funções na divisão do trabalho. A anomia aparece quando as normas perdem força e não regulam expectativas, fenômeno que Durkheim associou, inclusive, a certos tipos de suicídio.

Karl Marx parte do materialismo histórico: a base econômica, formada pelas forças produtivas e pelas relações de produção, condiciona a superestrutura política, jurídica e ideológica. Na sociedade capitalista, burguesia e proletariado ocupam posições opostas; a mais-valia explica a exploração, e a alienação descreve o trabalhador separado do produto, do processo e de si mesmo. Max Weber, por sua vez, privilegia a ação social dotada de sentido e a compreensão interpretativa. Ele distingue dominação tradicional, carismática e racional-legal, analisa a burocracia como forma eficiente, mas impessoal, de organização e relaciona, em A Ética Protestante e o Espírito do Capitalismo, valores religiosos calvinistas ao comportamento econômico moderno.

Além dos clássicos, o ENEM cobra cidadania e direitos, movimentos sociais, cultura e identidade, indústria cultural, preconceito, racismo, gênero, juventude, trabalho e precarização, globalização e novas tecnologias. Autores brasileiros como Gilberto Freyre, Sérgio Buarque de Holanda, Florestan Fernandes e Darcy Ribeiro ajudam a interpretar formação nacional, patriarcalismo, cordialidade, desigualdade racial e educação. A estratégia é ligar o texto-base ao conceito: identificar quem exerce poder, quem é excluído, qual norma está em disputa e que transformação histórica está em jogo.

## Glossário

**Fato social** — maneira coletiva de agir ou pensar, anterior ao indivíduo e capaz de pressioná-lo, como uma lei ou um costume.

**Anomia** — situação de enfraquecimento ou ausência de normas que orientem a vida social, gerando desorientação.

**Mais-valia** — parte do valor produzido pelo trabalhador que não lhe é paga como salário e é apropriada pelo capitalista.

**Dominação racional-legal** — obediência baseada em regras, leis e cargos formalmente definidos, típica do Estado e da burocracia modernos.

**Indústria cultural** — produção padronizada de bens culturais para consumo em massa, que pode uniformizar gostos e reduzir o pensamento crítico.
$pend$ as add) s
where a.id = '37df8c2b-ac7c-4e24-ab5d-c0883237d232'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Apostila de Cálculo Numérico
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Cálculo Numérico Computacional trata de resolver problemas matemáticos por aproximações controladas, quando a solução exata é impossível, cara ou desnecessária. Todo método começa com a análise de erros: erro absoluto e relativo, truncamento ao cortar uma série infinita e arredondamento pela representação finita dos números em ponto flutuante. Entender condicionamento é essencial, pois um problema mal condicionado amplifica pequenas perturbações na entrada e pode tornar inútil até um algoritmo estável.

Para encontrar raízes de equações não lineares, métodos como bisseção garantem convergência quando há troca de sinal, mas avançam devagar; Newton-Raphson usa a derivada e converge quadraticamente perto da raiz, embora dependa de um bom chute inicial; a secante dispensa derivada aproximando-a por diferenças. Em sistemas lineares, eliminação de Gauss com pivotamento parcial resolve sistemas densos, fatoração LU reaproveita o trabalho para vários vetores de termos independentes, e métodos iterativos como Jacobi, Gauss-Seidel e gradiente conjugado atendem sistemas grandes e esparsos.

Interpolação polinomial, por Lagrange ou diferenças divididas de Newton, aproxima funções por pontos conhecidos, mas graus altos em nós igualmente espaçados geram oscilações de Runge, o que motiva splines. Na integração numérica, trapézio e Simpson aproximam áreas com erros que caem conforme refinamos a malha, enquanto quadratura de Gauss escolhe nós ótimos para maior precisão com poucos pontos. Equações diferenciais ordinárias são resolvidas por Euler, Runge-Kutta e métodos de passo adaptativo, equilibrando erro local e custo. Em todos os casos, critério de parada, tolerância e estimativa de erro são parte da resposta, não detalhe opcional: um número sem margem de erro conhecida não é uma solução numérica confiável.

## Glossário

**Erro de truncamento** — diferença causada por substituir um processo infinito, como uma série, por uma versão finita e calculável.

**Pivotamento parcial** — troca de linhas na eliminação de Gauss para usar o maior pivô disponível e reduzir o crescimento dos erros de arredondamento.

**Método de Newton-Raphson** — iteração que usa a reta tangente à função para estimar a próxima aproximação da raiz, convergindo muito rápido perto dela.

**Spline** — função formada por polinômios de baixo grau ligados suavemente entre intervalos, evitando as oscilações da interpolação global.

**Condicionamento** — sensibilidade da solução a pequenas mudanças nos dados; problema mal condicionado transforma ruído pequeno em erro grande.
$pend$ as add) s
where a.id = '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Fundamentos da Segurança da Informação: Teoria e Prática
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Segurança da informação protege dados e sistemas contra acesso, alteração, destruição ou interrupção não autorizados. Sua base é a tríade CID: confidencialidade, garantir que só pessoas autorizadas acessem a informação; integridade, assegurar que ela não seja alterada indevidamente; e disponibilidade, manter sistemas acessíveis quando necessários. Somam-se autenticidade, não repúdio e privacidade, especialmente relevantes após a LGPD, que exige base legal, finalidade e proteção de dados pessoais no Brasil.

A gestão de riscos começa identificando ativos, ameaças e vulnerabilidades. Ameaça é o agente ou evento capaz de causar dano, como malware, phishing ou desastre natural; vulnerabilidade é a fraqueza explorável, como senha fraca ou software sem correção. O risco combina probabilidade e impacto, e pode ser tratado com mitigação, transferência (seguro), aceitação consciente ou eliminação da atividade. Normas como a ISO/IEC 27001 estruturam um Sistema de Gestão de Segurança da Informação com políticas, controles e melhoria contínua, enquanto o NIST Cybersecurity Framework organiza as funções identificar, proteger, detectar, responder e recuperar.

Na prática técnica, defesa em profundidade combina camadas: firewall e segmentação de rede, antivírus/EDR, atualizações constantes, backup testado e isolado contra ransomware, criptografia em trânsito (TLS) e em repouso, e autenticação multifator. Criptografia simétrica, como AES, usa a mesma chave para cifrar e decifrar e é rápida para grandes volumes; a assimétrica, como RSA e curvas elípticas, usa par de chaves pública e privada, viabilizando assinatura digital e troca segura de chaves. Hashes como SHA-256 verificam integridade, mas senhas exigem funções lentas e com salt, como bcrypt ou Argon2. O controle de acesso segue o princípio do menor privilégio e modelos como RBAC, baseado em papéis. Como o elo humano é frequentemente o mais fraco, conscientização contra engenharia social, políticas claras e resposta a incidentes bem ensaiada completam a proteção.

## Glossário

**Confidencialidade** — garantia de que a informação só é acessada por quem tem autorização para isso.

**Vulnerabilidade** — fraqueza em sistema, processo ou pessoa que pode ser explorada por uma ameaça.

**Criptografia assimétrica** — uso de um par de chaves, pública e privada, para cifrar, assinar e trocar segredos com segurança.

**Hash** — resumo matemático de tamanho fixo gerado a partir de um dado, usado para verificar integridade.

**Menor privilégio** — princípio de conceder a cada usuário apenas as permissões mínimas necessárias ao seu trabalho.
$pend$ as add) s
where a.id = '397543ac-e5d5-47f5-bce0-b9b978380089'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Química
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A Química no ENEM aparece dentro da prova de Ciências da Natureza e costuma conectar conceitos a situações do cotidiano, meio ambiente, indústria, saúde e energia. Os temas mais cobrados incluem estrutura atômica e tabela periódica, ligações químicas, funções inorgânicas (ácidos, bases, sais e óxidos), estequiometria, soluções e concentração, termoquímica, cinética, equilíbrio químico, eletroquímica e química orgânica básica. A leitura atenta do enunciado é decisiva, porque muitas questões trazem dados em tabelas, gráficos ou esquemas de processos industriais e pedem uma conclusão, não apenas uma conta.

Em estequiometria, o domínio de mol, massa molar e balanceamento de equações permite calcular quantidades de reagentes e produtos, rendimento e pureza. Em soluções, concentração comum, molaridade, diluição e titulação são frequentes, assim como pH e pOH ligados à acidez de produtos de limpeza, chuva ácida e tratamento de água. Termoquímica cobra entalpia, reações endotérmicas e exotérmicas e poder calorífico de combustíveis; cinética, fatores que alteram a velocidade da reação, como temperatura, concentração, superfície de contato e catalisador. Equilíbrio químico exige o princípio de Le Chatelier para prever deslocamentos, e eletroquímica aparece em pilhas, baterias, eletrólise e corrosão.

Na orgânica, identifique funções como álcool, aldeído, cetona, ácido carboxílico, éster e amina, além de isomeria, combustão de hidrocarbonetos, polímeros e impactos de plásticos e combustíveis fósseis. Temas ambientais — efeito estufa, camada de ozônio, eutrofização, tratamento de esgoto e reciclagem — costumam render questões interdisciplinares. Para estudar, alterne teoria curta com muitas questões comentadas, monte um mapa de fórmulas com o significado de cada símbolo e treine conversão de unidades, pois boa parte dos erros é de conta e leitura, não de conceito.

## Glossário

**Mol** — unidade de quantidade de matéria que corresponde a aproximadamente 6,02 × 10²³ partículas, usada nos cálculos estequiométricos.
**pH** — escala de 0 a 14 que indica a acidez de uma solução: abaixo de 7 é ácida, 7 é neutra e acima de 7 é básica.
**Catalisador** — substância que acelera uma reação química sem ser consumida nela, diminuindo a energia de ativação.
**Entalpia** — grandeza ligada ao calor trocado em uma reação; sua variação indica se a reação libera ou absorve calor.
**Isomeria** — fenômeno em que substâncias com a mesma fórmula molecular têm estruturas e propriedades diferentes.
$pend$ as add) s
where a.id = '39c5f44d-74bc-4b45-8ed0-6d3c07f86669'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Resumo sistemas operacionais
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Um sistema operacional (SO) é o software que gerencia o hardware e oferece serviços aos programas do usuário. Ele funciona como intermediário entre aplicações e recursos como processador, memória, disco e dispositivos de entrada e saída. Sem ele, cada programa teria de controlar diretamente o hardware, o que seria inviável. Exemplos são Linux, Windows, macOS e Android.

O núcleo do SO é o kernel, que roda em modo privilegiado (modo kernel) e controla operações críticas. Programas comuns rodam em modo usuário e pedem serviços ao kernel por meio de chamadas de sistema (system calls), como abrir um arquivo, criar um processo ou alocar memória. Essa separação protege o sistema: um programa com erro não deve derrubar os demais.

Um processo é um programa em execução, com seu espaço de memória, registradores e estado (pronto, executando, bloqueado). O escalonador decide qual processo usa a CPU, usando algoritmos como FCFS, SJF, prioridade e Round Robin, que reparte o tempo em fatias (quantum). Threads são fluxos de execução dentro de um processo, compartilhando memória, o que facilita comunicação, mas exige sincronização com mutexes e semáforos para evitar condições de corrida e deadlocks.

No gerenciamento de memória, a memória virtual permite que cada processo enxergue um espaço de endereçamento próprio, traduzido em páginas físicas pela MMU. Quando uma página não está na RAM, ocorre uma falta de página (page fault) e ela é trazida do disco; algoritmos como LRU e FIFO escolhem qual página substituir. O sistema de arquivos organiza dados em diretórios, controla permissões e usa estruturas como inodes no Linux. Por fim, o SO gerencia entrada e saída com drivers e interrupções, e oferece interface, seja linha de comando ou gráfica.

## Glossário

**Kernel** — núcleo do sistema operacional, responsável por gerenciar hardware e recursos em modo privilegiado.
**Processo** — programa em execução, com memória e estado próprios, gerenciado pelo sistema operacional.
**Chamada de sistema** — pedido que um programa faz ao kernel para usar um serviço, como ler um arquivo.
**Memória virtual** — técnica que dá a cada processo um espaço de memória próprio, usando RAM e disco de forma transparente.
**Deadlock** — situação em que processos ficam travados esperando recursos uns dos outros, sem nenhum avançar.
$pend$ as add) s
where a.id = '498f180b-3452-442e-9614-1db380502397'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Metodos de Pesquisa
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Métodos de pesquisa são os caminhos organizados para produzir conhecimento confiável, em vez de depender de opinião, achismo ou observação solta. Toda investigação começa com um problema bem formulado: uma pergunta clara, delimitada e respondível, acompanhada de objetivos que dizem o que se pretende descobrir. A partir daí, o pesquisador revisa a literatura existente para saber o que já foi estudado, evitar repetir erros e construir a base teórica que sustenta suas escolhas. Nessa etapa, citar corretamente as fontes não é formalidade: é o que separa trabalho acadêmico de plágio e permite a qualquer leitor verificar de onde veio cada afirmação.

A escolha da abordagem depende da natureza da pergunta. A pesquisa quantitativa trabalha com números, medições e análise estatística, sendo adequada para medir frequência, comparar grupos e testar relações entre variáveis, como em levantamentos com questionários fechados. A pesquisa qualitativa, por outro lado, busca compreender significados, percepções e contextos, usando entrevistas, observação e análise de conteúdo, sem reduzir o fenômeno a números. Há ainda a abordagem mista, que combina as duas para ganhar profundidade e confirmação. Quanto aos fins, a pesquisa pode ser exploratória, quando o tema é pouco conhecido; descritiva, quando detalha características de uma população ou fenômeno; ou explicativa, quando procura causas e efeitos.

Definido o desenho, vêm a coleta e a análise dos dados. É preciso decidir quem ou o que será estudado (população e amostra), quais instrumentos serão usados (questionário, entrevista, experimento, documentos) e como garantir validade e confiabilidade, isto é, se o instrumento mede mesmo o que deveria medir e se os resultados seriam consistentes numa repetição. Questões éticas atravessam todo o processo: consentimento dos participantes, sigilo das informações e honestidade na apresentação dos resultados, inclusive quando eles contrariam a hipótese inicial. Por fim, o trabalho é organizado em relatório ou artigo, com introdução, método, resultados, discussão e conclusão, seguindo normas como as da ABNT para formatação e referências. Dominar esse percurso é o que permite ler estudos criticamente e produzir os próprios com rigor.

## Glossário

**Hipótese** — Suposição inicial e testável sobre a resposta ao problema de pesquisa, que será confirmada ou refutada pelos dados coletados.

**Variável** — Característica que pode assumir valores diferentes no estudo, como idade, renda ou nota; a independente é a que se manipula ou observa como causa, e a dependente é o efeito medido.

**Amostra** — Parte representativa da população estudada, selecionada por critérios definidos para que as conclusões possam ser generalizadas com margem de erro conhecida.

**Revisão de literatura** — Levantamento e análise crítica do que já foi publicado sobre o tema, que fundamenta teoricamente a pesquisa e mostra onde ela contribui.

**Validade** — Grau em que um instrumento ou método mede realmente aquilo que se propõe a medir, sem distorções que comprometam as conclusões.
$pend$ as add) s
where a.id = '4ddd38b9-d151-494a-9cef-bd84c0e1e717'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Simulado ENEM — Linguagens, Códigos e suas Tecnologias
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A prova de Linguagens do ENEM tem 45 questões: 40 de Língua Portuguesa, Literatura, Artes, Educação Física e Tecnologias da Informação, mais 5 de língua estrangeira, inglês ou espanhol, escolhida na inscrição. O eixo central é a leitura: interpretação de textos de gêneros variados — notícias, crônicas, poemas, tirinhas, propagandas, infográficos, letras de música e textos científicos — identificando tese, argumentos, ironia, intertextualidade, efeitos de sentido de palavras e recursos expressivos. Questões de gramática aparecem quase sempre ligadas ao uso no texto, como função de conectivos, referenciação pronominal, variação linguística e adequação ao registro, e não como regra isolada.

Em literatura, o ENEM privilegia leitura de trechos de autores brasileiros e portugueses, relacionando obra, movimento literário e contexto histórico-social: romantismo e indianismo, realismo e crítica social de Machado de Assis, modernismo de 1922 e suas fases, literatura contemporânea e vozes antes marginalizadas, como autoras negras e indígenas. Não é prova de datas; é reconhecer tema, linguagem e visão de mundo no fragmento. Artes e Educação Física cobram leitura de imagens, manifestações culturais, patrimônio, esporte, corpo e saúde, sempre com interpretação. Na língua estrangeira, o foco é compreensão global e vocabulário pelo contexto, com textos curtos e perguntas de ideia principal, referência e inferência.

No simulado, administre o tempo: textos longos pedem leitura primeiro das perguntas para saber o que procurar, mas poemas e tirinhas exigem atenção aos detalhes. Elimine alternativas com generalizações absolutas (“sempre”, “nunca”), distorções do texto ou informações que ele não traz. Treine também a resistência: são 45 questões no mesmo dia da redação, então simular a sequência completa ajuda a medir fadiga e ritmo. Na correção, anote o tipo de erro — inferência indevida, vocabulário, desconhecimento do movimento literário — e revise com leitura ativa de textos semelhantes, pois em Linguagens o desempenho cresce mais com repertório de leitura do que com decoreba de regras.

## Glossário

**Intertextualidade** — diálogo entre textos, quando um faz referência, citação ou paródia de outro, produzindo novos sentidos.

**Variação linguística** — diferenças no uso da língua conforme região, grupo social, situação e época, sem que uma forma seja “errada” por si.

**Inferência** — conclusão obtida a partir de pistas do texto combinadas ao conhecimento do leitor, sem estar escrita literalmente.

**Modernismo** — movimento que, a partir da Semana de Arte Moderna de 1922, renovou a linguagem e buscou uma identidade cultural brasileira.

**Gênero textual** — tipo de texto com estrutura, finalidade e linguagem próprias, como crônica, notícia, propaganda ou tirinha.
$pend$ as add) s
where a.id = '582ce7c6-b55b-4a37-86f1-46f62d642ad4'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- História do Brasil e Geral
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

História no ENEM privilegia interpretação de fontes, comparação de períodos e temas como cidadania, trabalho, poder e cultura, em vez de datas decoradas. Em História Geral, caem Antiguidade clássica (democracia ateniense, escravidão, Império Romano), Idade Média (feudalismo, Igreja, cruzadas), Renascimento, Reforma Protestante, absolutismo, Iluminismo, Revolução Francesa, Revolução Industrial, imperialismo, as duas Guerras Mundiais, Guerra Fria, descolonização da África e da Ásia e globalização.

Na História do Brasil, o percurso começa com os povos indígenas e a colonização portuguesa a partir de 1500: pau-brasil, capitanias hereditárias, economia açucareira no Nordeste, escravidão africana, bandeirantismo, ciclo do ouro em Minas Gerais no século XVIII e revoltas como a Inconfidência Mineira. Em 1808, a vinda da família real abriu os portos; em 1822, veio a Independência, mantendo a monarquia e a escravidão. O Segundo Reinado teve café, Guerra do Paraguai, abolição em 1888 e queda da monarquia em 1889.

A República Velha foi marcada pela política do café com leite, coronelismo e revoltas como Canudos e Revolta da Vacina. A Era Vargas (1930-1945) trouxe industrialização, leis trabalhistas e ditadura do Estado Novo. Depois vieram o populismo, o golpe de 1964 e a ditadura militar até 1985, com censura, repressão e resistência. A redemocratização culminou na Constituição de 1988, a "Constituição Cidadã".

Temas transversais muito cobrados: escravidão e resistência negra (quilombos, Zumbi), questão indígena, mulheres na história, movimentos sociais, patrimônio cultural e memória. Para responder, identifique a fonte, seu autor e contexto, e relacione o documento ao processo histórico mais amplo.

## Glossário

**Coronelismo** — poder dos grandes fazendeiros ("coronéis") sobre a política local na República Velha, com voto de cabresto.
**Estado Novo** — ditadura de Getúlio Vargas entre 1937 e 1945, com censura e centralização do poder.
**Imperialismo** — dominação política e econômica de países ricos sobre territórios da África e da Ásia no século XIX.
**Quilombo** — comunidade formada por escravizados fugidos, como Palmares, símbolo de resistência negra.
**Redemocratização** — retorno do Brasil à democracia após a ditadura militar, consolidado com a Constituição de 1988.
$pend$ as add) s
where a.id = '5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- APOSTILA BUSCA HEURÍSTICA 22/04/26
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Busca heurística é o conjunto de estratégias de Inteligência Artificial para encontrar soluções em espaços de estados grandes demais para exploração exaustiva. O problema é modelado com estado inicial, ações possíveis, modelo de transição, teste de objetivo e custo de caminho. Buscas sem informação, como largura, profundidade e custo uniforme, expandem nós sem saber se estão perto da meta; funcionam em espaços pequenos, mas explodem combinatorialmente quando o fator de ramificação cresce.

A heurística entra como estimativa do custo restante até o objetivo, normalmente escrita como h(n). Na busca gulosa, escolhe-se sempre o nó com menor h, o que é rápido, mas pode cair em becos e não garante a melhor solução. O algoritmo A* combina custo já percorrido g(n) com a estimativa h(n) na função f(n) = g(n) + h(n); se a heurística for admissível, isto é, nunca superestimar o custo real, o A* encontra a solução ótima. Consistência é uma condição mais forte que evita reexpandir nós. Boas heurísticas nascem de relaxar o problema: em rotas no mapa, distância em linha reta; no quebra-cabeça de 8 peças, número de peças fora do lugar ou soma das distâncias de Manhattan.

Quando nem o A* cabe na memória, variantes como IDA*, busca em feixe e algoritmos de melhoria local assumem o papel. Subida de encosta, têmpera simulada e algoritmos genéticos tratam problemas de otimização em que o caminho importa menos que a configuração final, aceitando movimentos piores com probabilidade controlada para escapar de ótimos locais. A escolha depende de completude, otimalidade, tempo e memória disponíveis, e do custo de calcular a heurística: uma estimativa muito precisa, mas cara, pode anular o ganho de expandir menos nós.

## Glossário

**Heurística h(n)** — estimativa do custo que falta de um estado até o objetivo, usada para guiar a busca aos nós mais promissores.

**Heurística admissível** — estimativa que nunca passa do custo real restante; é a condição para o A* garantir solução ótima.

**Algoritmo A*** — busca que ordena nós por f(n) = g(n) + h(n), somando custo já gasto e estimativa do que falta.

**Ótimo local** — solução melhor que as vizinhas imediatas, mas pior que a melhor solução global, onde buscas locais podem ficar presas.

**Têmpera simulada** — método que aceita movimentos piores no início, com probabilidade decrescente, para escapar de ótimos locais.
$pend$ as add) s
where a.id = '5bece10e-76e8-4eac-ab30-27c8d6f856da'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Simulado ENEM — Ciências Humanas
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A prova de Ciências Humanas e suas Tecnologias do ENEM reúne História, Geografia, Filosofia e Sociologia em 45 questões interdisciplinares, aplicadas no primeiro dia junto com Linguagens e Redação. Diferente de provas conteudistas, o ENEM cobra interpretação: cada questão traz um texto-base — trecho de documento histórico, mapa, gráfico, charge, foto ou citação de um pensador — e pede que o candidato relacione aquele material a um conceito ou processo. Por isso, no simulado, a estratégia começa pela leitura do comando da questão (o que exatamente está sendo perguntado) e só depois pelo texto-base, sublinhando palavras-chave e eliminando alternativas que contradizem o texto ou tratam de outro período.

Os temas mais recorrentes incluem, em História: Brasil Colônia e escravidão, Era Vargas, ditadura militar, Guerra Fria, revoluções e cidadania; em Geografia: urbanização, questões ambientais, globalização, geopolítica, agricultura e indústria no Brasil, migrações e cartografia; em Filosofia: ética, política em autores como Platão, Aristóteles, Rousseau e Kant, e questões de conhecimento e existência; em Sociologia: cultura, trabalho, desigualdade, movimentos sociais, Estado e democracia, com autores como Durkheim, Weber e Marx. Questões de atualidades aparecem ligadas a esses conceitos, e não como notícia isolada: por exemplo, uma charge sobre redes sociais pode cobrar o conceito de indústria cultural ou de esfera pública.

No simulado, o treino deve reproduzir as condições reais: tempo controlado (cerca de três minutos por questão, reservando tempo para a redação), sem consulta, e correção comentada depois. Ao corrigir, vale classificar os erros: falta de conteúdo, interpretação do texto-base, distração com alternativa parcialmente certa ou gestão de tempo. A Teoria de Resposta ao Item (TRI) valoriza coerência — acertar questões fáceis e médias pesa para a nota —, então não compensa travar em uma questão difícil: marque, pule e volte se sobrar tempo. Registrar os temas errados em uma lista de revisão e refazer questões semelhantes do banco de provas anteriores é o que transforma o simulado em ganho real de desempenho, em vez de apenas uma nota de treino.

## Glossário

**Texto-base** — Material de apoio da questão (texto, mapa, gráfico ou imagem) do qual se extrai a informação para responder.
**Interdisciplinaridade** — Integração de duas ou mais disciplinas numa mesma questão, como História e Geografia tratando da urbanização.
**TRI** — Teoria de Resposta ao Item: método de correção do ENEM que considera a dificuldade das questões e a coerência das respostas.
**Indústria cultural** — Conceito da Escola de Frankfurt para a produção padronizada de bens culturais voltada ao consumo em massa.
**Cidadania** — Conjunto de direitos e deveres civis, políticos e sociais que garante a participação do indivíduo na sociedade.
$pend$ as add) s
where a.id = '6190ea4c-5dac-4015-8503-7017d4879787'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Apostila de Redes de Computadores: Da Comutacao ao Roteamento
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Redes de computadores existem para permitir que máquinas troquem dados de forma confiável, rápida e organizada, mesmo quando estão em salas diferentes ou em continentes distintos. Para estudar esse caminho, é útil separar duas ideias centrais: comutação e roteamento. A comutação trata de como a informação atravessa os equipamentos intermediários. Na comutação de circuitos, usada na telefonia clássica, um caminho físico é reservado durante toda a chamada, o que garante qualidade constante, mas desperdiça recursos nos silêncios. Na comutação de pacotes, base da internet, a mensagem é dividida em pacotes pequenos, cada um com cabeçalho de destino, e eles viajam de forma independente, compartilhando os enlaces com outros usuários. Isso aumenta o aproveitamento da rede, embora possa gerar atrasos variáveis, perda de pacotes e chegada fora de ordem, problemas tratados pelas camadas superiores.

Dentro de uma rede local, switches fazem comutação usando endereços MAC. Eles aprendem em qual porta cada equipamento está, observando o endereço de origem dos quadros recebidos, e depois encaminham cada quadro apenas para a porta correta, reduzindo colisões e tráfego desnecessário. Hubs antigos, ao contrário, repetiam tudo para todos. Já o roteamento acontece entre redes diferentes: roteadores analisam o endereço IP de destino, consultam sua tabela de rotas e escolhem o próximo salto mais adequado. Essa tabela pode ser configurada manualmente ou construída por protocolos dinâmicos como RIP, OSPF e BGP, que trocam informações sobre caminhos disponíveis, custos e falhas.

Na prática, um acesso a um site combina os dois mecanismos: o computador envia quadros ao switch, o roteador da rede local encaminha pacotes para a internet, vários roteadores intermediários decidem saltos até o destino e, na rede final, outro switch entrega os dados ao servidor. Entender essa sequência ajuda a diagnosticar lentidão, perda de conexão e erros de configuração, distinguindo problemas locais, de endereçamento IP ou de rota externa.

## Glossário

**Comutação de pacotes** — forma de enviar dados divididos em pacotes independentes, que compartilham os enlaces da rede e são remontados no destino.

**Switch** — equipamento de rede local que encaminha quadros para a porta correta com base no endereço MAC do destinatário.

**Roteador** — equipamento que interliga redes diferentes e escolhe o melhor caminho para os pacotes usando o endereço IP.

**Tabela de rotas** — lista consultada pelo roteador para decidir para onde enviar um pacote conforme a rede de destino.

**Endereço MAC** — identificador físico da placa de rede, usado na comunicação dentro da rede local.
$pend$ as add) s
where a.id = '620da9c1-e8de-4292-9edd-89e2a9ca0eaf'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Dicionário do programador
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O dicionário do programador reúne os termos que aparecem todos os dias em código, documentação, entrevistas e conversas de equipe, e que muitas vezes são usados em inglês mesmo falando português. Dominar esse vocabulário acelera a leitura de tutoriais, mensagens de erro e discussões técnicas. Os termos se organizam em grupos. Na base da programação estão variável, função, parâmetro, retorno, loop, condicional, array, objeto e string. Em estrutura de código aparecem classe, método, herança, encapsulamento, biblioteca, framework e dependência. No trabalho em equipe surgem repositório, commit, branch, merge, pull request, deploy e rollback.

Outro grupo essencial é o de erros e qualidade: bug é o defeito, debug é o processo de investigá-lo, log é o registro do que o sistema fez, e teste automatizado verifica se o comportamento continua correto após mudanças. Refatorar significa melhorar a estrutura interna do código sem mudar o que ele faz por fora, enquanto dívida técnica é o custo futuro acumulado por atalhos tomados hoje. Em web e dados, termos como frontend, backend, API, endpoint, requisição, resposta, banco de dados, query e cache aparecem em praticamente qualquer projeto.

Também vale conhecer as expressões do dia a dia: hardcode é deixar um valor fixo no código em vez de configurável; workaround é uma solução temporária para contornar um problema; e quebrar a build significa introduzir uma alteração que impede o projeto de compilar ou passar nos testes. A melhor forma de fixar o vocabulário é usá-lo: ao estudar um termo novo, procure um exemplo real no seu próprio código e explique o conceito com suas palavras, como se estivesse ensinando outra pessoa.

## Glossário

**Bug** — defeito no programa que faz ele se comportar de forma diferente do esperado.
**Commit** — registro de um conjunto de alterações no repositório, com uma mensagem que explica o que mudou e por quê.
**Framework** — estrutura pronta de código que fornece a base e as regras para construir aplicações, evitando começar do zero.
**Refatoração** — melhoria da organização interna do código sem alterar seu comportamento externo.
**Cache** — armazenamento temporário de dados já obtidos, para responder mais rápido sem repetir o trabalho ou a consulta.
$pend$ as add) s
where a.id = '68da982d-e557-4aea-b12f-9ba828ce55a6'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Artes e Cultura
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Artes no ENEM aparece dentro da prova de Linguagens, sempre ligada a contexto histórico, social e cultural. As questões apresentam obras de pintura, escultura, música, teatro, dança, cinema, fotografia e arte urbana, pedindo que o estudante interprete elementos formais — cor, linha, composição, ritmo, enquadramento — e relacione a obra ao seu tempo e à intenção do artista.

É importante conhecer os grandes movimentos: Renascimento, com perspectiva e humanismo; Barroco, marcado por contraste de luz e sombra e emoção religiosa; Romantismo e Realismo no século XIX; e as vanguardas europeias do início do século XX, como cubismo, surrealismo, expressionismo e dadaísmo, que romperam com a representação fiel da realidade. No Brasil, destacam-se a Semana de Arte Moderna de 1922, com Tarsila do Amaral, Anita Malfatti e Oswald de Andrade, o modernismo antropofágico, a bossa nova, o tropicalismo dos anos 1960 e a arte contemporânea, incluindo grafite e instalações.

Também são cobradas manifestações da cultura popular e afro-brasileira e indígena: maracatu, frevo, congada, capoeira, festas juninas, artesanato e patrimônio material e imaterial. O ENEM valoriza a diversidade cultural e costuma criticar visões eurocêntricas, pedindo leitura de obras que denunciam desigualdade, racismo, ditadura ou destruição ambiental, como nas canções de protesto e no teatro de Augusto Boal.

Para resolver, observe primeiro a imagem ou o trecho, identifique a linguagem artística envolvida e pergunte: quem produziu, quando, para quem e com que objetivo? Alternativas erradas geralmente trazem descrições genéricas ou trocam o movimento artístico. Conhecer o vocabulário básico das artes visuais, da música e do teatro ajuda a eliminar opções.

## Glossário

**Vanguarda** — movimento artístico que rompe com padrões anteriores e propõe novas formas de expressão, como o cubismo.
**Antropofagia cultural** — ideia modernista de "devorar" influências estrangeiras e transformá-las em algo brasileiro.
**Patrimônio imaterial** — bem cultural sem forma física, como uma festa, um saber ou uma dança tradicional.
**Composição** — organização dos elementos visuais de uma obra, como cores, linhas e volumes, no espaço.
**Arte urbana** — manifestação artística feita em espaços públicos, como grafite e muralismo, dialogando com a cidade.
$pend$ as add) s
where a.id = '69f66556-5a9a-4297-9751-c7a3a0b237b6'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- resumo prova linguagem informais e autônomatos
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Linguagens formais estudam conjuntos de cadeias (strings) formadas a partir de um alfabeto, usando regras precisas. Um alfabeto Σ é um conjunto finito de símbolos, como {a, b}. Uma cadeia é uma sequência finita desses símbolos, e a cadeia vazia é representada por ε. Uma linguagem é qualquer conjunto de cadeias sobre um alfabeto; por exemplo, todas as cadeias com número par de a's.

Autômatos são máquinas abstratas que reconhecem linguagens. O autômato finito determinístico (AFD) tem estados, um estado inicial, estados de aceitação e uma função de transição que, para cada estado e símbolo, indica exatamente um próximo estado. Ele lê a cadeia símbolo a símbolo e aceita se terminar em estado de aceitação. O autômato finito não determinístico (AFN) pode ter várias transições possíveis e transições com ε, mas reconhece exatamente as mesmas linguagens que o AFD: as linguagens regulares, também descritas por expressões regulares e gramáticas regulares.

Nem toda linguagem é regular. A linguagem {aⁿbⁿ | n ≥ 0}, com quantidades iguais de a's e b's, exige memória ilimitada para contar, e o lema do bombeamento prova que nenhum autômato finito a reconhece. Para ela, usa-se o autômato de pilha, que acrescenta uma pilha como memória, reconhecendo linguagens livres de contexto, geradas por gramáticas livres de contexto — base da sintaxe das linguagens de programação.

No topo da hierarquia de Chomsky está a máquina de Turing, com fita infinita, que reconhece linguagens recursivamente enumeráveis e define o limite do que é computável. Para a prova, domine: construir AFDs a partir de descrições, converter AFN em AFD, escrever expressões regulares, aplicar o lema do bombeamento e classificar linguagens na hierarquia.

## Glossário

**Alfabeto** — conjunto finito de símbolos usados para formar cadeias, representado por Σ.
**Cadeia** — sequência finita de símbolos de um alfabeto; a cadeia vazia é ε.
**AFD** — autômato finito determinístico: máquina de estados com uma única transição possível por símbolo.
**Linguagem regular** — linguagem reconhecida por autômato finito e descrita por expressão regular.
**Lema do bombeamento** — ferramenta para provar que uma linguagem não é regular, mostrando que cadeias longas não podem ser "bombeadas".
$pend$ as add) s
where a.id = '6f3b59e8-dcf5-42cd-84ea-d8a4fbd51d29'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Filosofia
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Filosofia no ENEM aparece em textos de pensadores clássicos e contemporâneos, exigindo compreender o argumento e aplicá-lo a situações atuais. Os temas mais cobrados são ética, política, conhecimento, liberdade e existência. Não basta reconhecer o nome do filósofo: é preciso entender o que ele defende e por quê.

Na Antiguidade, Sócrates valorizava o diálogo e o autoconhecimento ("só sei que nada sei"); Platão dividia o mundo entre sensível e inteligível, com o mito da caverna criticando quem confunde aparência com verdade; Aristóteles defendia a virtude como hábito e o meio-termo entre excessos, além de ver o ser humano como animal político. Na modernidade, Descartes fundou o racionalismo com o "penso, logo existo", enquanto Locke e Hume representaram o empirismo, segundo o qual o conhecimento vem da experiência. Kant tentou superar essa disputa, mostrando que a mente organiza os dados dos sentidos por categorias como tempo e espaço.

Na filosofia política, Maquiavel separou política e moral; Hobbes defendeu um Estado forte para evitar a guerra de todos contra todos; Locke e Rousseau formularam o contrato social, com Rousseau destacando a vontade geral. Marx criticou o capitalismo, a alienação do trabalho e a ideologia. No século XX, Sartre afirmou que "a existência precede a essência": somos livres e responsáveis por nossas escolhas. Foucault analisou as relações entre poder e saber, e a bioética contemporânea discute limites da ciência, meio ambiente e direitos.

Para resolver, leia o trecho identificando tese, justificativa e conclusão. Alternativas erradas costumam atribuir ao autor o contrário do que ele pensa ou trocar conceitos, como confundir ética (reflexão sobre valores) com moral (costumes de uma sociedade).

## Glossário

**Ética** — reflexão filosófica sobre o bem, o mal e os valores que orientam a conduta humana.
**Contrato social** — acordo hipotético pelo qual indivíduos criam o Estado e aceitam suas leis em troca de segurança e direitos.
**Alienação** — em Marx, situação em que o trabalhador se estranha do produto e do sentido do próprio trabalho.
**Empirismo** — corrente que afirma que todo conhecimento vem da experiência dos sentidos.
**Existencialismo** — filosofia que destaca liberdade, responsabilidade e a construção do sentido da própria vida.
$pend$ as add) s
where a.id = '74317ba6-3a17-4315-913b-bc9d0d27c477'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Gestão de Projetos I — Apostila Acadêmica NP1
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Gestão de Projetos I apresenta o projeto como esforço temporário, com início e fim definidos, que entrega um produto, serviço ou resultado único sob restrições de escopo, prazo, custo e qualidade. A apostila para a NP1 organiza a base conceitual: diferença entre projeto, programa e portfólio; ciclo de vida com fases de iniciação, planejamento, execução, monitoramento e encerramento; e o papel do gerente de projetos como integrador entre patrocinador, equipe e demais partes interessadas.

Na iniciação, o termo de abertura autoriza formalmente o projeto, registra objetivo, justificativa, premissas, restrições e critérios de sucesso, enquanto a análise de stakeholders mapeia quem influencia ou é influenciado e como cada um deve ser engajado. No planejamento, o escopo é detalhado e decomposto na Estrutura Analítica do Projeto (EAP), que quebra entregas em pacotes de trabalho gerenciáveis e evita o chamado aumento descontrolado de escopo. A partir da EAP definem-se atividades, sequenciamento, dependências e estimativas de duração, formando o cronograma; o método do caminho crítico identifica a sequência mais longa de tarefas dependentes e, portanto, a menor duração possível do projeto, além das folgas das demais atividades.

Custos são estimados por analogia, parâmetros ou composição bottom-up e consolidados em orçamento com reservas de contingência. Riscos são identificados, analisados qualitativa e quantitativamente e tratados com respostas de evitar, mitigar, transferir ou aceitar. Qualidade, recursos, comunicações e aquisições completam o plano. Durante a execução e o controle, indicadores como valor agregado comparam custo e avanço reais com o planejado, permitindo corrigir desvios antes que virem atraso ou estouro. O encerramento formaliza aceite, lições aprendidas e liberação da equipe, fechando o ciclo com registro reutilizável.

## Glossário

**Termo de abertura** — documento que autoriza o projeto, nomeia o gerente e registra objetivo, justificativa e critérios de sucesso.

**EAP (Estrutura Analítica do Projeto)** — decomposição hierárquica das entregas em pacotes de trabalho menores, base para prazo e custo.

**Caminho crítico** — sequência mais longa de atividades dependentes; qualquer atraso nela atrasa a entrega final do projeto.

**Stakeholder** — pessoa ou grupo que influencia o projeto ou é afetado por ele, como patrocinador, cliente e equipe.

**Valor agregado** — técnica que compara escopo entregue, prazo e custo com o planejado para medir desempenho e prever desvios.
$pend$ as add) s
where a.id = '773fa9ba-6714-4968-87fc-6989515f7c01'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- gerencia de memoria android
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O gerenciamento de memória no Android parte de um fato central: cada aplicativo roda em seu próprio processo, com uma máquina virtual própria (hoje o ART, Android Runtime) e um limite de heap definido pelo aparelho. Diferente de um programa de desktop, o app Android não pode assumir memória abundante nem permanente, porque o sistema operacional pode encerrar seu processo a qualquer momento para liberar recursos para o aplicativo em primeiro plano. Entender esse ciclo é essencial para escrever apps que não travam, não são mortos pelo sistema e não desperdiçam bateria.

A memória é dividida em regiões com comportamentos distintos. O heap guarda os objetos Java/Kotlin criados com `new`, gerenciado pelo coletor de lixo (garbage collector), que libera objetos sem referências. A stack guarda variáveis locais e chamadas de método de cada thread. Recursos nativos, como bitmaps de imagens grandes, buffers e bibliotecas em C/C++ via NDK, ocupam memória fora do heap gerenciado, mas contam para o limite total do processo. Vazamentos clássicos acontecem quando um objeto de vida longa, como um singleton ou uma variável estática, mantém referência a uma Activity já destruída, impedindo sua coleta; o mesmo ocorre com listeners, handlers e caches sem limite de tamanho.

O sistema classifica os processos por importância — primeiro plano, visível, serviço, segundo plano e vazio — e, sob pressão de memória, o mecanismo chamado Low Memory Killer encerra primeiro os menos importantes. Para cooperar, o desenvolvedor deve responder a callbacks como `onTrimMemory()`, liberando caches quando o sistema avisa que a memória está escassa, usar estruturas como `LruCache` com tamanho controlado, carregar imagens no tamanho exato da tela, reutilizar objetos em trechos críticos e evitar alocações dentro de loops e de métodos de desenho. Ferramentas como o Android Studio Profiler, o Memory Profiler e a biblioteca LeakCanary ajudam a detectar vazamentos e picos de alocação antes que virem travamentos (OutOfMemoryError) nas mãos do usuário.

## Glossário

**Heap** — Região de memória onde vivem os objetos criados pelo aplicativo, com tamanho limitado por processo e limpeza feita pelo coletor de lixo.

**Garbage collector (coletor de lixo)** — Mecanismo do ART que identifica e libera objetos que não são mais referenciados, devolvendo espaço ao heap.

**Vazamento de memória (memory leak)** — Situação em que objetos que não são mais necessários continuam referenciados e nunca são coletados, consumindo memória até travar o app.

**Low Memory Killer** — Componente do sistema que encerra processos de menor importância quando a memória do aparelho fica escassa.

**onTrimMemory()** — Callback pelo qual o Android avisa o aplicativo sobre pressão de memória, para que ele libere caches e recursos dispensáveis.
$pend$ as add) s
where a.id = '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Canivete suíço do estudante
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O canivete suíço do estudante é o conjunto de ferramentas e métodos que resolve a maioria dos problemas da vida acadêmica sem depender de improviso. A base é organização: uma agenda ou aplicativo de tarefas para prazos de provas, trabalhos e entregas, com lembretes antecipados, evita a perda de pontos por esquecimento. Junto disso, um sistema simples de arquivos — pastas por disciplina, nomes padronizados com data e assunto, e backup em nuvem — garante encontrar qualquer material em segundos na véspera da prova.

Na hora de estudar, três técnicas têm evidência forte. A recuperação ativa consiste em fechar o material e tentar lembrar ou resolver questões, em vez de apenas reler e sublinhar. A repetição espaçada revisa o conteúdo em intervalos crescentes (um dia, três dias, uma semana), combatendo a curva do esquecimento; aplicativos de flashcards automatizam esse agendamento. O método Pomodoro divide o estudo em blocos de foco, por exemplo 25 minutos com 5 de pausa, reduzindo a procrastinação e a fadiga mental. Resumos próprios, mapas mentais e ensinar o conteúdo a outra pessoa completam o arsenal, porque obrigam a reorganizar a informação com as próprias palavras.

As ferramentas digitais entram como apoio: editores de texto com formatação ABNT, gerenciadores de referências para citações, planilhas para controlar notas e frequência, conversores e leitores de PDF para anotar artigos, e gravador ou transcritor para aulas importantes, sempre com permissão. Por fim, o canivete inclui cuidado básico: sono regular, pausas de tela e revisão semanal do planejamento. Ferramenta nenhuma compensa a ausência de constância; o ganho real vem de usar poucas ferramentas bem, todos os dias, em vez de colecionar aplicativos novos a cada semana.

## Glossário

**Recuperação ativa** — técnica de estudar tentando lembrar a informação sem olhar o material, o que fixa muito mais que reler.
**Repetição espaçada** — revisão do conteúdo em intervalos de tempo cada vez maiores, programada para vencer o esquecimento.
**Pomodoro** — método de foco em blocos curtos de estudo, geralmente 25 minutos, intercalados com pausas breves.
**Flashcard** — cartão de pergunta e resposta usado para memorizar conceitos, datas, fórmulas e vocabulário.
**ABNT** — conjunto de normas brasileiras que padroniza a formatação de trabalhos acadêmicos, citações e referências.
$pend$ as add) s
where a.id = '80ae236b-c6ba-4eb9-a0b0-c16931c1ff56'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Aspectos Teóricos da Computação
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Aspectos Teóricos da Computação estuda os limites do que pode ser computado e o custo de computar, antes mesmo de escrever código. O ponto de partida são os modelos formais: autômatos finitos reconhecem linguagens regulares, autômatos de pilha reconhecem linguagens livres de contexto e a Máquina de Turing reconhece linguagens recursivamente enumeráveis, formando a hierarquia de Chomsky. Cada modelo acrescenta memória e poder expressivo, e também muda o tipo de problema que ele consegue resolver.

A partir daí surge a computabilidade. A tese de Church-Turing afirma que tudo que é intuitivamente computável pode ser calculado por uma Máquina de Turing. Nem tudo, porém, é decidível: o problema da parada prova, por diagonalização, que não existe algoritmo capaz de dizer, para qualquer programa e entrada, se ele termina ou entra em loop infinito. Reduções permitem transferir essa indecidibilidade para outros problemas, como saber se dois programas são equivalentes.

Quando o problema é decidível, entra a complexidade computacional, que mede tempo e espaço em função do tamanho da entrada usando notação assintótica como O, Ω e Θ. As classes P e NP organizam essa discussão: P reúne problemas resolvidos em tempo polinomial, NP reúne aqueles cuja solução pode ser verificada em tempo polinomial. Problemas NP-completos, como SAT e o caixeiro-viajante em sua versão de decisão, são os mais difíceis de NP; se um deles ganhar solução polinomial, todos ganham. A pergunta P versus NP permanece aberta e orienta escolhas práticas: diante de um problema NP-difícil, o caminho costuma ser heurística, aproximação ou restrição das instâncias, em vez de busca exata. Por fim, gramáticas, expressões regulares e linguagens formais conectam a teoria à construção de compiladores, validadores e parsers usados no dia a dia.

## Glossário

**Autômato finito** — modelo com número limitado de estados que lê uma entrada símbolo a símbolo e aceita ou rejeita a cadeia, como um validador simples de formato.

**Máquina de Turing** — modelo teórico com fita infinita, cabeçote de leitura e escrita e regras de transição; é a referência para definir o que é computável.

**Problema da parada** — questão de decidir se um programa qualquer termina; foi provado indecidível, ou seja, nenhum algoritmo responde isso sempre corretamente.

**Classe NP** — conjunto de problemas cuja resposta afirmativa pode ser conferida rapidamente, em tempo polinomial, mesmo que encontrá-la seja difícil.

**Redução** — transformação de um problema em outro de modo que resolver o segundo resolve o primeiro; usada para provar dificuldade ou indecidibilidade.
$pend$ as add) s
where a.id = '832561dd-ce84-4db6-b729-9740aed7749a'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Busca A estrela 29/04/26
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A busca A* (lê-se “A estrela”) é um algoritmo de busca informada usado para encontrar o caminho de menor custo entre um nó inicial e um objetivo em um grafo, como em mapas, jogos, robótica e planejamento de rotas. Diferente da busca em largura ou do Dijkstra, que exploram sem uma estimativa de direção, o A* combina o custo já percorrido com uma estimativa do custo restante. Para cada nó n, calcula f(n) = g(n) + h(n), em que g(n) é o custo real do início até n e h(n) é a heurística, isto é, uma estimativa admissível do custo de n até o objetivo. A cada passo, o algoritmo retira da lista aberta (open list) o nó com menor f, gera seus vizinhos, atualiza g quando encontra um caminho mais barato e registra o nó pai para reconstruir a rota ao final. Os nós já expandidos vão para a lista fechada (closed list) para evitar reprocessamento desnecessário.

A qualidade da heurística decide a eficiência. Em grades com movimento em quatro direções, a distância de Manhattan (|x1-x2| + |y1-y2|) costuma ser adequada; com diagonais, usa-se a distância octil; em espaço livre, a distância euclidiana. Uma heurística admissível nunca superestima o custo real, e uma heurística consistente também satisfaz h(n) ≤ custo(n, n') + h(n') para cada vizinho n'. Com admissibilidade (e, em grafos, consistência), o A* é completo — encontra solução se ela existir — e ótimo, devolvendo o caminho de menor custo. Se h(n) = 0 para todos, ele se reduz ao Dijkstra; se g for ignorado, aproxima-se da busca gulosa, mais rápida porém sem garantia de otimalidade.

Na prática, a implementação usa uma fila de prioridade (heap) ordenada por f, dicionários para g e para o pai, e desempate por menor h para avançar mais direto ao objetivo. Os custos típicos são tempo e memória proporcionais ao número de nós expandidos, o que pode ser alto em mapas grandes. Variantes como Weighted A*, que multiplica h por um peso maior que 1, trocam um pouco de otimalidade por muito menos expansões, úteis em jogos em tempo real. Para estudar, vale simular manualmente uma grade pequena anotando g, h e f de cada célula e observar como uma heurística ruim espalha a busca, enquanto uma boa concentra a exploração na direção do objetivo.

## Glossário

**Heurística** — Estimativa do custo restante até o objetivo, usada para guiar a busca na direção mais promissora.
**Admissibilidade** — Propriedade de a heurística nunca superestimar o custo real, condição para o A* garantir o caminho ótimo.
**Lista aberta** — Conjunto de nós descobertos e ainda não expandidos, geralmente mantido como fila de prioridade pelo valor f.
**Lista fechada** — Conjunto de nós já expandidos, que não precisam ser processados novamente.
**Distância de Manhattan** — Soma das diferenças absolutas em x e y; heurística típica em grades com movimentos horizontais e verticais.
$pend$ as add) s
where a.id = '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Língua Portuguesa e Literatura
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

No ENEM, Linguagens é menos uma prova de regras decoradas e mais de leitura: a maioria das questões apresenta um texto — notícia, crônica, poema, charge, propaganda, tirinha, letra de música — e pede interpretação, função da linguagem, variação linguística ou efeito de sentido de uma escolha do autor. A estratégia central é ler o comando antes das alternativas, localizar no texto a evidência da resposta e desconfiar de opções que extrapolam o que foi dito ou trocam um detalhe decisivo.

Em interpretação, domine inferência (o que se conclui sem estar escrito), pressuposto e subentendido, ironia, intertextualidade e os elementos da comunicação: emissor, receptor, mensagem, canal, código e contexto, ligados às funções da linguagem — emotiva, conativa, referencial, fática, metalinguística e poética. Gêneros textuais aparecem pelo propósito comunicativo: convencer, informar, instruir, emocionar. Variação linguística é tema recorrente e exige reconhecer registros formal e informal, regionalismos, gírias e preconceito linguístico, entendendo que adequação ao contexto importa mais que "certo ou errado" absoluto.

Na gramática aplicada, o ENEM cobra o uso, não a nomenclatura isolada: coesão por pronomes, conjunções e sinônimos; valor semântico dos conectivos (oposição, causa, conclusão); tempos e modos verbais e seu efeito de certeza ou hipótese; pontuação como recurso de sentido; e figuras de linguagem — metáfora, metonímia, hipérbole, eufemismo, antítese, personificação — sempre perguntando o efeito produzido. Em literatura, a prova privilegia leitura de trechos e relação com o contexto histórico e estético, sem exigir datas decoradas: reconhecer características de escolas como Romantismo, Realismo, Modernismo e literatura contemporânea dentro do texto. Por fim, treine gestão de tempo: são 45 questões de Linguagens incluindo língua estrangeira, então questões longas de texto-base devem ser resolvidas com leitura ativa e marcação de palavras-chave, deixando as mais trabalhosas para uma segunda passada.

## Glossário

**Inferência** — conclusão que o leitor tira a partir de pistas do texto, mesmo sem a informação estar escrita explicitamente.
**Coesão textual** — ligação entre frases e parágrafos por conectivos, pronomes e sinônimos, que dá unidade ao texto.
**Função conativa** — função da linguagem voltada a influenciar o receptor, comum em propagandas e ordens, com verbos no imperativo.
**Intertextualidade** — diálogo entre textos, quando um faz referência, paródia ou citação de outro já conhecido.
**Variação linguística** — diferentes formas de usar a língua conforme região, idade, grupo social e situação de comunicação.
$pend$ as add) s
where a.id = '9301b428-7560-4c00-9593-de1b7daa91e0'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Sistemas Operacionais Abertos e Mobile
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Sistemas Operacionais Abertos e Mobile compara arquiteturas de sistemas de código aberto, com foco em Linux e Android, e o que muda quando o hardware é um celular: bateria limitada, sensores, conectividade intermitente e interação por toque. No Linux, o kernel monolítico modular gerencia processos, memória virtual, sistema de arquivos e dispositivos, enquanto o espaço de usuário reúne bibliotecas, shell e serviços. A filosofia de ferramentas pequenas que se combinam por pipes, permissões por usuário e grupo e a hierarquia de diretórios padronizada explicam boa parte da administração do sistema.

Processos e threads são escalonados pelo kernel, que também arbitra memória com paginação, cache de páginas e, sob pressão, mecanismos de encerramento de processos. Chamadas de sistema formam a fronteira entre aplicação e kernel; sinais, pipes, sockets e memória compartilhada cuidam da comunicação entre processos. Sistemas de arquivos como ext4 e F2FS diferem em journaling, desempenho em memória flash e recuperação após queda de energia.

O Android reaproveita o kernel Linux, mas acrescenta camadas próprias: a máquina virtual ART executa o bytecode dos aplicativos, cada app roda isolado em sua própria sandbox com permissões declaradas, e componentes como Activity, Service, Broadcast Receiver e Content Provider organizam o ciclo de vida. O gerenciador de energia impõe limites a tarefas em segundo plano, o Doze adia sincronizações e alarmes, e atualizações A/B permitem trocar de partição com retorno seguro em caso de falha. Segurança envolve SELinux em modo obrigatório, assinatura de aplicativos, permissões em tempo de execução e inicialização verificada. Entender essa pilha ajuda a diagnosticar consumo de bateria, travamentos por falta de memória e diferenças entre distribuições Linux de servidor, desktop e embarcadas.

## Glossário

**Kernel** — núcleo do sistema operacional que controla CPU, memória e dispositivos e atende pedidos das aplicações por chamadas de sistema.

**Sandbox** — isolamento que impede um aplicativo de acessar arquivos e dados de outro sem permissão explícita, comum no Android.

**ART** — ambiente de execução do Android que compila o código dos apps para instruções nativas, melhorando desempenho e consumo.

**SELinux** — mecanismo de controle de acesso obrigatório no Linux e Android que limita o que cada processo pode fazer, mesmo como administrador.

**Doze** — modo de economia do Android que adia rede, alarmes e sincronizações quando o aparelho fica ocioso e com a tela desligada.
$pend$ as add) s
where a.id = '955b811b-c633-474e-8322-4167e55dfed7'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Gramaticas geram linguagens produzindo cadeias 23/04/26
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Uma gramática formal é um mecanismo gerador de linguagens: a partir de regras de produção, ela deriva cadeias de símbolos terminais, e o conjunto de todas as cadeias deriváveis é a linguagem gerada. Formalmente, uma gramática é uma quádrupla G = (V, Σ, P, S), onde V é o conjunto de variáveis (não terminais), Σ é o alfabeto de terminais, P é o conjunto de produções e S é o símbolo inicial. Uma derivação é uma sequência de substituições: começa em S e, a cada passo, troca-se uma variável pelo lado direito de alguma produção, até restarem só terminais — ou a derivação nunca termina, e aquela cadeia não é gerada.

Por exemplo, a gramática S → aSb | ε gera as cadeias ε, ab, aabb, aaabbb, ou seja, a linguagem {aⁿbⁿ | n ≥ 0}. Já S → aS | bS | ε gera todas as cadeias sobre {a, b}. Observar derivações concretas ajuda a descobrir o padrão: quantos símbolos de cada tipo aparecem, em que ordem e com que dependências entre eles.

A hierarquia de Chomsky classifica as gramáticas pelo formato das produções. Gramáticas regulares (tipo 3) têm produções como A → aB ou A → a e geram linguagens regulares, reconhecidas por autômatos finitos. Gramáticas livres de contexto (tipo 2) têm um único não terminal à esquerda, A → α, e geram linguagens reconhecidas por autômatos de pilha; são a base da sintaxe de linguagens de programação, podendo ser representadas por árvores de derivação. Gramáticas sensíveis ao contexto (tipo 1) e irrestritas (tipo 0) são ainda mais poderosas, chegando às linguagens reconhecidas por máquinas de Turing.

Ambiguidade ocorre quando uma cadeia tem duas árvores de derivação distintas, problema sério em compiladores. Para exercícios, pratique: dada a gramática, gere cadeias e identifique a linguagem; dada a linguagem, construa a gramática; e classifique cada gramática na hierarquia observando o formato das produções.

## Glossário

**Produção** — regra de substituição da gramática, como S → aSb, que troca uma variável por uma sequência de símbolos.
**Derivação** — sequência de aplicações de produções que transforma o símbolo inicial em uma cadeia de terminais.
**Terminal** — símbolo do alfabeto final da linguagem, que aparece nas cadeias geradas e não é substituído.
**Não terminal** — variável da gramática, substituível pelas produções, que não aparece na cadeia final.
**Ambiguidade** — situação em que uma mesma cadeia pode ser derivada por duas árvores de derivação diferentes.
$pend$ as add) s
where a.id = '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Simulado ENEM — Redação
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A redação do ENEM é um texto dissertativo-argumentativo de até 30 linhas, escrito a partir de uma proposta temática acompanhada de textos motivadores. O candidato deve defender um ponto de vista sobre um problema social, cultural, científico ou político brasileiro, apresentando argumentos consistentes e uma proposta de intervenção que respeite os direitos humanos. Não se trata de narrar uma história nem de apenas expor informações: é preciso tomar posição, sustentá-la com repertório sociocultural produtivo e fechar com solução detalhada para o problema discutido.

A correção segue cinco competências, cada uma valendo até 200 pontos. A Competência I avalia o domínio da norma culta da língua portuguesa, incluindo ortografia, acentuação, concordância, regência e pontuação. A Competência II verifica a compreensão do tema e a aplicação de conceitos de várias áreas do conhecimento, além do respeito à estrutura dissertativa; fugir do tema ou escrever outro gênero zera a redação. A Competência III trata da seleção e organização dos argumentos em defesa do ponto de vista, exigindo projeto de texto, ou seja, planejamento visível na progressão das ideias. A Competência IV avalia os mecanismos linguísticos de coesão, como conectivos, pronomes e sinônimos que ligam frases e parágrafos sem repetições excessivas. A Competência V, frequentemente a mais decisiva, exige proposta de intervenção completa, com cinco elementos: agente (quem faz), ação (o que faz), meio ou modo (como faz), efeito ou finalidade (para quê) e detalhamento de um desses elementos.

Na prática de simulado, a estratégia vencedora combina leitura atenta dos textos motivadores para identificar o recorte exato do tema, repertório legitimado e pertinente — dados, leis, filósofos, fatos históricos e obras culturais relacionados ao problema, nunca citações decoradas e soltas — e estrutura clássica em quatro parágrafos: introdução com tese, dois desenvolvimentos com argumentos distintos e conclusão com a intervenção. Treinar com temas anteriores, cronometrar o tempo de escrita e revisar a própria produção competência por competência são os hábitos que transformam nota mediana em nota acima de 900.

## Glossário

**Tese** — Posicionamento claro do autor sobre o tema, apresentado na introdução e defendido ao longo de todo o texto.

**Repertório sociocultural** — Conjunto de conhecimentos de áreas como história, filosofia, literatura e atualidades usado para fundamentar os argumentos; é produtivo quando se relaciona de fato ao tema.

**Proposta de intervenção** — Solução para o problema discutido, exigida na conclusão com agente, ação, meio, efeito e detalhamento, sempre respeitando os direitos humanos.

**Coesão textual** — Ligação entre frases e parágrafos por meio de conectivos e retomadas, que garante fluidez e clareza na leitura.

**Textos motivadores** — Coletânea de textos, dados e imagens que acompanha a proposta e ajuda a delimitar o tema, sem que devam ser copiados.
$pend$ as add) s
where a.id = '9f2c85f9-bfd9-4b6b-a150-a1128d9f9996'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- resumo NP1
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Este resumo reúne os tópicos clássicos da primeira avaliação de Processamento de Imagem e Visão Computacional. Comece pela formação da imagem: sensores convertem luz em sinal elétrico, e a digitalização exige amostragem espacial e quantização de intensidade. Saiba calcular o tamanho de uma imagem: uma foto de 1024 × 1024 pixels em 8 bits ocupa 1 MB; em RGB, o triplo. Relações entre pixels caem com frequência: vizinhança-4 considera os vizinhos horizontais e verticais, vizinhança-8 inclui as diagonais, e a conectividade define quando dois pixels pertencem ao mesmo objeto — cuidado com o paradoxo de conectividade, em que objeto e fundo devem usar critérios complementares.

O segundo bloco é o histograma e as transformações de intensidade. Interpretar um histograma é saber dizer se a imagem está escura, clara ou com baixo contraste apenas olhando a distribuição. Equalização de histograma, alargamento de contraste (contrast stretching) e limiarização global são as técnicas centrais; domine a ideia de função de mapeamento T(r) = s e os efeitos do negativo, da transformação logarítmica (expande tons escuros) e da potência/gama (γ < 1 clareia, γ > 1 escurece).

O terceiro bloco é a filtragem espacial. Filtros passa-baixas (média, gaussiano, mediana) suavizam; passa-altas (Laplaciano, Sobel, Prewitt) realçam bordas e detalhes. Saiba aplicar uma máscara 3×3 manualmente em uma matriz pequena, tratando as bordas por preenchimento com zeros ou replicação, e diferencie correlação de convolução pelo espelhamento do kernel. Por fim, revise ruídos típicos — gaussiano, sal-e-pimenta e speckle — e qual filtro combina com cada um, além de operações aritméticas e lógicas entre imagens, como subtração para detectar movimento e máscaras AND/OR para recortar regiões de interesse. Quem domina esses quatro blocos com exemplos numéricos pequenos chega à prova cobrindo a maior parte do conteúdo cobrado.

## Glossário

**Vizinhança-8** — conjunto dos oito pixels ao redor de um pixel central, incluindo os diagonais; base para definir conectividade.
**Equalização de histograma** — técnica que redistribui as intensidades para tornar o histograma mais uniforme, aumentando o contraste global.
**Correção gama** — transformação de potência que clareia ou escurece a imagem de forma não linear, compensando a resposta de telas e sensores.
**Filtro da mediana** — filtro não linear que substitui cada pixel pela mediana da vizinhança; excelente contra ruído sal-e-pimenta.
**Ruído sal-e-pimenta** — ruído impulsivo que troca pixels aleatórios por preto (0) ou branco (255), como grãos sobre a imagem.
$pend$ as add) s
where a.id = 'a7a085da-bc81-4083-9211-3a1a2f4ef923'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Introdução às Ferramentas de Análise de Dados e Gestão de Projetos Operacionais
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A Pesquisa Operacional nasceu da necessidade de decidir bem com recursos escassos: dado um objetivo (maximizar lucro, minimizar custo ou tempo) e um conjunto de restrições (orçamento, capacidade, mão de obra, demanda), busca-se a melhor alocação possível. O caminho clássico é modelar o problema — definir variáveis de decisão, função objetivo e restrições —, resolver o modelo e interpretar a solução no contexto real, testando sua sensibilidade a mudanças nos dados.

A ferramenta mais conhecida é a programação linear, resolvida pelo método simplex e hoje embutida em planilhas e softwares como o Solver do Excel, o LINGO e bibliotecas de otimização em Python. Problemas de transporte, designação de tarefas, mistura de produtos e dieta são aplicações típicas. Quando as variáveis precisam ser inteiras — quantos caminhões, quantas máquinas — usa-se programação inteira; quando há incerteza, entram simulação de Monte Carlo, teoria das filas (para dimensionar atendentes e tempos de espera) e análise de decisão com árvores e valor esperado.

Na gestão de projetos operacionais, o foco muda para prazo e sequência: a estrutura analítica do projeto (EAP) decompõe o escopo em pacotes de trabalho; o diagrama de rede e o método do caminho crítico (CPM) identificam a cadeia de atividades que determina a duração total e onde atrasos são fatais; o PERT trata durações incertas com estimativas otimista, provável e pessimista. O gráfico de Gantt visualiza o cronograma, e a curva S acompanha custo e avanço físico ao longo do tempo. Ferramentas de análise de dados sustentam tudo isso: estatística descritiva, gráficos de Pareto para priorizar causas, diagramas de Ishikawa, controle estatístico de processo e dashboards com indicadores como OEE, lead time e nível de serviço. Dominar esse conjunto é transformar intuição gerencial em decisão quantificada e auditável.

## Glossário

**Programação linear** — técnica de otimização em que objetivo e restrições são funções lineares das variáveis de decisão.
**Função objetivo** — expressão matemática que representa o que se quer maximizar ou minimizar, como lucro ou custo total.
**Caminho crítico** — sequência mais longa de atividades dependentes de um projeto; qualquer atraso nela atrasa a entrega final.
**Simulação de Monte Carlo** — método que roda milhares de cenários sorteando valores de variáveis incertas para estimar a distribuição dos resultados.
**Gráfico de Pareto** — gráfico de barras ordenadas que mostra quais causas concentram a maior parte dos problemas, guiando prioridades.
$pend$ as add) s
where a.id = 'b132f212-5ede-4522-92d3-b0ead2cd8ce2'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Educação Física e Saúde
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Educação Física no ENEM vai muito além de regras de esportes. As questões tratam do corpo, do movimento e da saúde em perspectiva social: sedentarismo, obesidade, alimentação, doping, inclusão de pessoas com deficiência, gênero no esporte, mídia esportiva e história das práticas corporais. O estudante precisa interpretar textos, gráficos e situações-problema relacionando atividade física e qualidade de vida.

Um eixo central é a diferença entre atividade física (qualquer movimento do corpo com gasto de energia, como subir escadas), exercício físico (atividade planejada e repetida, como musculação ou corrida) e esporte (prática institucionalizada, com regras e competição). A Organização Mundial da Saúde recomenda pelo menos 150 minutos semanais de atividade moderada para adultos, pois o sedentarismo aumenta o risco de doenças cardiovasculares, diabetes tipo 2, hipertensão e alguns tipos de câncer.

Também aparecem temas como frequência cardíaca, gasto calórico, índice de massa corporal (IMC) e suas limitações, transtornos alimentares ligados à busca pelo corpo ideal, uso de anabolizantes e seus efeitos, e a importância do aquecimento e do alongamento na prevenção de lesões. Nos esportes coletivos, cobram-se fundamentos, sistemas táticos e valores como cooperação e fair play; nos individuais, capacidades físicas como força, resistência, velocidade, flexibilidade e coordenação.

A prova ainda aborda cultura corporal: capoeira, danças folclóricas, jogos populares, lutas e ginásticas, além de megaeventos como Olimpíadas e Copa do Mundo e seus impactos econômicos e sociais. Questões sobre inclusão destacam o esporte paralímpico e adaptações de regras. Para acertar, relacione sempre o enunciado a saúde, cidadania e crítica social, desconfie de alternativas que tratam exercício como solução única ou que reforçam padrões estéticos excludentes.

## Glossário

**Sedentarismo** — estilo de vida com pouca ou nenhuma atividade física regular, prejudicial à saúde.
**IMC** — índice de massa corporal, calculado dividindo o peso pela altura ao quadrado; indica faixas de peso, mas tem limitações.
**Capacidades físicas** — qualidades do corpo desenvolvidas pelo treino, como força, resistência, velocidade e flexibilidade.
**Doping** — uso de substâncias proibidas para melhorar artificialmente o desempenho esportivo.
**Fair play** — jogo limpo: respeito às regras, aos adversários e ao espírito esportivo.
$pend$ as add) s
where a.id = 'b18a056c-4439-4d62-b48b-3cfaaf7c909b'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Apostila Completa de Inteligência Artificial resumo NP2
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Inteligência Artificial é a área da Ciência da Computação que constrói sistemas capazes de realizar tarefas que exigiriam inteligência humana: perceber, raciocinar, aprender, planejar e usar linguagem. Para a NP2, o conteúdo costuma se organizar em grandes blocos. O primeiro é a resolução de problemas por busca: agentes formulam estados, ações, teste de objetivo e custo de caminho, e aplicam buscas não informadas (largura, profundidade, custo uniforme) ou informadas por heurística (gulosa e A*), avaliando completude, otimalidade e complexidade de tempo e memória. O segundo bloco é a busca adversarial, para jogos como xadrez e damas, com o algoritmo minimax — que assume oponente ótimo alternando maximização e minimização — e a poda alfa-beta, que corta ramos que não afetam a decisão final, permitindo aprofundar mais a árvore de jogo.

O terceiro bloco trata de representação de conhecimento e raciocínio: lógica proposicional e de primeira ordem, inferência por resolução, redes semânticas, frames e sistemas especialistas baseados em regras “se-então”. O quarto é o aprendizado de máquina, em que o sistema melhora com dados em vez de regras escritas à mão: aprendizado supervisionado (classificação e regressão, como árvores de decisão, k-NN e redes neurais), não supervisionado (agrupamento, como k-means) e por reforço (agente que aprende por recompensas). Redes neurais artificiais, inspiradas em neurônios, combinam camadas de unidades com pesos ajustados por retropropagação do erro; o aprendizado profundo usa muitas camadas e grandes volumes de dados, sustentando avanços em visão computacional e processamento de linguagem natural, incluindo os modelos de linguagem atuais.

Completam a apostila temas como agentes inteligentes (percepção, atuação, racionalidade e tipos de ambiente), sistemas fuzzy para lidar com incerteza e imprecisão, algoritmos genéticos inspirados na evolução, e as questões éticas: viés nos dados, explicabilidade, privacidade e impacto no trabalho. Para revisar, o caminho eficiente é montar um mapa ligando cada técnica ao tipo de problema que ela resolve — busca para planejamento, minimax para jogos, lógica para dedução, aprendizado para padrões em dados — e treinar exercícios de execução manual, como expandir nós em uma busca A* ou montar uma árvore de decisão, que são os formatos mais cobrados em prova.

## Glossário

**Agente inteligente** — Sistema que percebe o ambiente por sensores e age sobre ele por atuadores, buscando atingir seus objetivos de forma racional.
**Minimax** — Algoritmo de decisão para jogos de dois jogadores que alterna escolhas de maximização e minimização assumindo um oponente ótimo.
**Aprendizado supervisionado** — Aprendizado a partir de exemplos rotulados, em que o modelo aprende a mapear entradas para saídas conhecidas.
**Retropropagação (backpropagation)** — Método que ajusta os pesos de uma rede neural propagando o erro da saída de volta pelas camadas.
**Sistema especialista** — Programa que usa uma base de conhecimento de regras de um domínio para imitar o raciocínio de um especialista humano.
$pend$ as add) s
where a.id = 'b2bf84ee-fd08-4853-b847-f41f499a154c'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Variáveis e operadores
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Em Sistemas Operacionais Abertos e Mobile, o estudo de variáveis e operadores aparece principalmente no shell script (Bash) do Linux e na programação de aplicativos móveis. No shell, uma variável guarda um valor — texto, número ou caminho de arquivo — e é criada sem espaços ao redor do sinal de igual, como `nome="Kaique"` ou `contador=0`. Para usar o valor, coloca-se o cifrão antes do nome: `echo $nome` ou, de forma mais segura, `echo "${nome}"`, com chaves para delimitar o nome e aspas para preservar espaços. Variáveis de ambiente, como `PATH`, `HOME` e `USER`, já vêm definidas pelo sistema e podem ser exportadas com `export` para ficarem disponíveis aos processos filhos. Variáveis especiais também são comuns: `$0` é o nome do script, `$1`, `$2` são os argumentos passados, `$#` é a quantidade de argumentos e `$?` guarda o código de saída do último comando, essencial para tratar erros.

Os operadores permitem manipular e comparar esses valores. Operadores aritméticos em Bash são usados dentro de `$(( ))`, como `$((a + b))`, `$((a * b))` e `$((a % b))` para o resto da divisão. Operadores de comparação para números aparecem em testes: `-eq` (igual), `-ne` (diferente), `-lt` (menor), `-gt` (maior), `-le` e `-ge`. Para textos, usa-se `=` para igualdade, `!=` para diferença, `-z` para verificar se a string está vazia e `-n` se não está. Operadores de arquivo testam condições como `-f` (é arquivo comum), `-d` (é diretório) e `-e` (existe). Já os operadores lógicos `&&` (e), `||` (ou) e `!` (não) combinam condições e controlam o fluxo: por exemplo, `mkdir backup && echo "criado"` só imprime a mensagem se o comando anterior der certo.

Dominar variáveis e operadores é a base para automatizar tarefas no Linux — scripts de backup, instalação, monitoramento — e também reforça a lógica usada em linguagens mobile como Kotlin e Java, onde variáveis têm tipos declarados e operadores semelhantes. Os erros mais comuns de iniciante são colocar espaços ao redor do `=`, esquecer o `$` ao ler a variável e não usar aspas, fazendo o shell quebrar textos com espaços em vários argumentos. Praticar com scripts curtos, imprimindo valores com `echo` a cada passo, é a forma mais rápida de fixar esse conteúdo.

## Glossário

**Variável de ambiente** — Variável definida pelo sistema operacional, como `PATH` e `HOME`, acessível aos programas e scripts em execução.
**Operador** — Símbolo que realiza uma operação sobre valores, como `+` para somar, `=` para atribuir e `&&` para o “e” lógico.
**Expansão de variável** — Substituição do nome da variável pelo seu valor, feita pelo shell quando encontra `$nome` ou `${nome}`.
**Código de saída** — Número retornado por um comando ao terminar, guardado em `$?`; zero indica sucesso e valores diferentes indicam erro.
**Shell script** — Arquivo de texto com comandos do shell executados em sequência para automatizar tarefas no sistema.
$pend$ as add) s
where a.id = 'b3331340-8327-45d4-a990-85a86745156b'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Exercícios Resolvidos: Notação Científica e Potências de Dez
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A notação científica é uma forma compacta de escrever números muito grandes ou muito pequenos, frequentes em computação, física e engenharia. Um número está nessa notação quando é escrito como um coeficiente entre 1 e 10, multiplicado por uma potência de dez. Assim, 45.000 vira 4,5 × 10⁴, porque deslocamos a vírgula quatro casas para a esquerda, e 0,00032 vira 3,2 × 10⁻⁴, porque a vírgula anda quatro casas para a direita e o expoente fica negativo. O sinal do expoente indica, portanto, a ordem de grandeza: positivo para números grandes, negativo para frações pequenas.

Nos exercícios resolvidos, o primeiro passo é sempre normalizar o coeficiente. Escrever 37 × 10³ não está errado como valor, mas não é a forma padrão; o correto é 3,7 × 10⁴. Da mesma maneira, 0,85 × 10⁻² deve virar 8,5 × 10⁻³. Nas multiplicações, multiplicam-se os coeficientes e somam-se os expoentes: (2 × 10³) × (3 × 10⁵) = 6 × 10⁸. Nas divisões, dividem-se os coeficientes e subtraem-se os expoentes. Já na adição e na subtração, é obrigatório igualar os expoentes antes de somar os coeficientes, por exemplo transformando 4 × 10⁵ em 40 × 10⁴ para somar com 3 × 10⁴.

Em arquitetura de computadores, potências de dez ajudam a comparar ordens de grandeza de frequência, tempo e capacidade, embora a área também use potências de dois para memória. Um processador de 3 GHz executa cerca de 3 × 10⁹ ciclos por segundo, enquanto um acesso de 10 nanossegundos corresponde a 1 × 10⁻⁸ segundo. Dominar essas conversões evita erros de escala e permite estimar rapidamente se um resultado faz sentido antes de conferir a conta completa.

## Glossário

**Notação científica** — escrita de um número como coeficiente entre 1 e 10 multiplicado por uma potência de dez.

**Coeficiente** — parte do número que fica antes da potência de dez, como o 4,5 em 4,5 × 10⁴.

**Expoente** — número que indica quantas vezes a base dez é multiplicada, ou quantas casas a vírgula se desloca.

**Ordem de grandeza** — estimativa da escala de um número, dada principalmente pela potência de dez mais próxima dele.

**Normalizar** — ajustar o coeficiente para ficar entre 1 e 10, corrigindo o expoente na mesma proporção.
$pend$ as add) s
where a.id = 'b3ce7b92-9d48-40cd-8f8d-efda1c31b8e5'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- resumo para op exame Arquitetura de Redes de Computadores: Modelos, Protocolos e Funcionamento
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Arquitetura de redes é a forma como computadores se comunicam de maneira organizada, dividindo a comunicação em camadas, cada uma com função própria e protocolos específicos. Os dois modelos de referência são o OSI, com sete camadas (física, enlace, rede, transporte, sessão, apresentação e aplicação), criado como modelo conceitual, e o TCP/IP, com quatro ou cinco camadas, que é o modelo realmente usado na internet. Entender essa divisão ajuda a localizar onde um problema ocorre: cabo desconectado é camada física, endereço MAC é enlace, endereço IP e roteamento são rede, e portas TCP/UDP pertencem ao transporte.

Na camada de rede, o protocolo IP entrega pacotes entre redes diferentes usando endereçamento lógico (IPv4, com 32 bits, e IPv6, com 128 bits) e roteadores que escolhem o melhor caminho. Protocolos auxiliares como ARP traduzem IP para MAC na rede local, ICMP testa conectividade com ping e traceroute, e DHCP distribui endereços automaticamente. Na camada de transporte, o TCP garante entrega confiável, ordenada e com controle de fluxo e de congestionamento, ideal para web, e-mail e transferência de arquivos; já o UDP é simples e rápido, sem garantia de entrega, preferido em streaming, jogos online e chamadas de voz, onde atraso é pior que uma pequena perda.

Na camada de aplicação ficam os protocolos que o usuário percebe: HTTP/HTTPS para web, DNS para traduzir nomes em endereços IP, SMTP/IMAP/POP3 para e-mail, FTP para arquivos e SSH para acesso remoto seguro. Para o exame, é essencial saber encapsulamento — cada camada adiciona seu cabeçalho ao dado, formando quadro, pacote e segmento —, diferenciar switch (enlace, usa MAC) de roteador (rede, usa IP), e dominar subnetting: máscara de rede, endereço de rede, broadcast e quantidade de hosts por sub-rede.

## Glossário

**Modelo OSI** — modelo conceitual de sete camadas que organiza as funções da comunicação em rede, da transmissão física até a aplicação.
**TCP** — protocolo de transporte confiável e orientado à conexão, que confirma a entrega e reordena os dados recebidos.
**UDP** — protocolo de transporte rápido e sem conexão, que não garante entrega nem ordem, usado em streaming e jogos.
**DNS** — sistema que traduz nomes de domínio, como um endereço de site, para o endereço IP correspondente.
**Subnetting** — divisão de uma rede IP em sub-redes menores usando a máscara, para organizar endereços e limitar broadcast.
$pend$ as add) s
where a.id = 'b40152e5-2606-4686-9306-9d592c805269'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Literatura Brasileira e Portuguesa
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A literatura em língua portuguesa começa, para fins de estudo, no trovadorismo medieval, com cantigas de amor, de amigo e de escárnio, e ganha forma clássica com Camões, cujo Os Lusíadas (1572) celebra as navegações portuguesas em versos decassílabos. No Brasil colonial, o barroco de Gregório de Matos mistura religião, sátira e o conflito entre corpo e alma, enquanto o arcadismo busca simplicidade pastoril e o lema fugere urbem, com Tomás Antônio Gonzaga e sua Marília de Dirceu.

O século XIX consolida a literatura brasileira. O romantismo constrói a identidade nacional: indianismo de José de Alencar em O Guarani e Iracema, poesia de Gonçalves Dias e o lirismo tardio e pessimista de Álvares de Azevedo. Contra o idealismo romântico reagem o realismo e o naturalismo: Machado de Assis, com Memórias Póstumas de Brás Cubas e Dom Casmurro, cria narradores irônicos e ambíguos que desmontam as certezas do leitor; Aluísio Azevedo, em O Cortiço, aplica determinismo e descrição crua da coletividade. Na poesia, parnasianismo busca forma perfeita e impessoalidade, e o simbolismo de Cruz e Sousa aposta em musicalidade e transcendência.

O modernismo rompe com esse passado: a Semana de Arte Moderna de 1922, com Mário e Oswald de Andrade, defende linguagem brasileira, liberdade formal e a antropofagia cultural. A geração de 1930 aprofunda o romance social e regional — Graciliano Ramos, Jorge Amado, Rachel de Queiroz — e a poesia de Carlos Drummond de Andrade e Cecília Meireles. Depois vêm a experimentação de Guimarães Rosa, que reinventa a língua do sertão em Grande Sertão: Veredas, a introspecção de Clarice Lispector, o concretismo dos irmãos Campos e, em Portugal, Fernando Pessoa e seus heterônimos, além de Saramago e seu romance histórico e alegórico. Estudar essa linha do tempo relacionando cada escola ao contexto histórico é o caminho para reconhecer, em qualquer trecho, as marcas de época, tema e linguagem.

## Glossário

**Trovadorismo** — primeira escola da literatura portuguesa, medieval, marcada pelas cantigas de amor, de amigo e de escárnio e maldizer.
**Indianismo** — vertente do romantismo brasileiro que idealiza o indígena como herói nacional, como nas obras de José de Alencar.
**Naturalismo** — estética que descreve o ser humano determinado por meio, raça e momento, com cenas cruas e olhar científico.
**Antropofagia cultural** — proposta modernista de Oswald de Andrade de "devorar" influências estrangeiras e transformá-las em arte brasileira própria.
**Heterônimo** — personalidade literária completa criada por Fernando Pessoa, com biografia e estilo próprios, como Alberto Caeiro e Álvaro de Campos.
$pend$ as add) s
where a.id = 'be86cb1b-85a4-4379-971f-94f6f87bd04a'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Redação: da estrutura à nota 1000
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A redação do ENEM é um texto dissertativo-argumentativo de até 30 linhas, no qual o candidato defende um ponto de vista sobre um problema social brasileiro e propõe uma intervenção que respeite os direitos humanos. A nota máxima depende de cinco competências: domínio da norma culta; compreensão do tema e estrutura dissertativa; seleção e organização de argumentos; coesão textual; e proposta de intervenção completa. Zerar ocorre, entre outros motivos, por fuga total ao tema, texto insuficiente, desrespeito aos direitos humanos na proposta ou cópia integral dos textos motivadores.

A estrutura mais segura tem quatro parágrafos. Na introdução, contextualize o tema com um repertório pertinente — dado, fato histórico, obra, lei ou conceito —, apresente o problema e feche com a tese, que anuncia os dois eixos argumentativos. Nos dois parágrafos de desenvolvimento, cada um deve ter tópico frasal, explicação causal, repertório legitimado e produtivo, e fechamento crítico. Repertório produtivo não é enfeite: ele precisa provar ou ilustrar o argumento. Causas recorrentes incluem negligência estatal, desigualdade socioeconômica, herança histórica, falta de educação/informação e naturalização cultural do problema.

Na conclusão, retome a tese e apresente a proposta com cinco elementos: agente (quem faz), ação (o que faz), meio/modo (como), finalidade (para quê) e detalhamento de um desses elementos. Evite agentes vagos como “a sociedade” sem especificar instituições; prefira Ministério da Educação, prefeituras, escolas, mídia, empresas ou organizações da sociedade civil, conforme o tema. A coesão exige conectivos variados e corretos — ademais, entretanto, por conseguinte, nesse sentido, diante disso — sem repetir o mesmo operador. Revise concordância, regência, crase, pontuação e acentuação, pois desvios frequentes derrubam a Competência 1. Treinar com temas anteriores, cronometrar a produção e reescrever corrigindo uma competência por vez é o caminho mais consistente para sair da faixa dos 700 e aproximar-se dos 1000.

## Glossário

**Tese** — posicionamento central defendido no texto, apresentado na introdução e sustentado pelos argumentos.

**Repertório sociocultural** — conhecimento de outras áreas (história, dados, leis, obras) usado para fundamentar a argumentação.

**Tópico frasal** — frase inicial do parágrafo de desenvolvimento que resume a ideia que será explicada.

**Coesão textual** — ligação lógica e gramatical entre frases e parágrafos, feita com conectivos, pronomes e retomadas.

**Proposta de intervenção** — solução apresentada na conclusão, com agente, ação, meio, finalidade e detalhamento.
$pend$ as add) s
where a.id = 'd0133ac6-8d19-45cb-9b4e-4e0ea5eff568'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- NP2 Teoria dos Grafos: Conceitos, Representações e Algoritmos Clássicos
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Um grafo G = (V, E) é formado por um conjunto de vértices V e um conjunto de arestas E que ligam pares de vértices. Grafos podem ser direcionados (arestas com sentido, como ruas de mão única) ou não direcionados, ponderados (arestas com pesos, como distâncias ou custos) ou não ponderados, simples ou com laços e arestas múltiplas. Conceitos básicos incluem grau de um vértice (número de arestas incidentes), caminho, ciclo, conectividade, componente conexa, subgrafo, grafo completo, bipartido e árvore — grafo conexo e acíclico com n−1 arestas para n vértices. Esses conceitos modelam redes de computadores, mapas, redes sociais, dependências entre tarefas e muitos outros problemas.

As duas representações clássicas são a matriz de adjacência, uma tabela n×n que indica se existe aresta entre cada par de vértices — consulta rápida, mas memória O(n²) —, e a lista de adjacência, em que cada vértice guarda a lista de seus vizinhos — memória O(n+m), ideal para grafos esparsos. A escolha afeta o desempenho dos algoritmos de travessia: a busca em largura (BFS) usa uma fila, explora nível a nível e encontra o menor caminho em número de arestas em grafos não ponderados; a busca em profundidade (DFS) usa pilha ou recursão, mergulha por um caminho até o fim e serve para detectar ciclos, ordenar topologicamente e encontrar componentes fortemente conexas.

Entre os algoritmos clássicos, Dijkstra encontra os menores caminhos a partir de uma origem em grafos com pesos não negativos, usando fila de prioridade; Bellman-Ford aceita pesos negativos e detecta ciclos negativos, ao custo de ser mais lento; Floyd-Warshall calcula distâncias entre todos os pares. Para árvore geradora mínima, Kruskal ordena as arestas e adiciona as que não formam ciclo, usando a estrutura union-find, enquanto Prim cresce a árvore a partir de um vértice escolhendo sempre a aresta mais barata que sai dela. Completam o repertório a ordenação topológica em grafos acíclicos dirigidos (DAGs) e os algoritmos de fluxo máximo. Para a NP2, vale saber executar cada algoritmo passo a passo em um grafo pequeno, indicar sua complexidade e escolher o algoritmo certo conforme o problema: pesos negativos pedem Bellman-Ford, todos os pares pedem Floyd-Warshall, e conectar tudo com custo mínimo pede Kruskal ou Prim.

## Glossário

**Grau de um vértice** — Número de arestas ligadas àquele vértice; em grafos direcionados, separa-se em grau de entrada e de saída.
**Lista de adjacência** — Representação em que cada vértice guarda a lista dos seus vizinhos, econômica em memória para grafos esparsos.
**Busca em largura (BFS)** — Travessia que visita os vértices nível a nível usando uma fila, encontrando o caminho mais curto em grafos sem pesos.
**Árvore geradora mínima** — Árvore que conecta todos os vértices do grafo com o menor custo total possível, sem formar ciclos.
**Ordenação topológica** — Ordem linear dos vértices de um grafo dirigido acíclico em que cada aresta vai de um vértice anterior para um posterior, usada em dependências de tarefas.
$pend$ as add) s
where a.id = 'd2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Simulado ENEM — Matemática e suas Tecnologias
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

A prova de Matemática e suas Tecnologias do ENEM reúne 45 questões de múltipla escolha centradas na aplicação prática dos conteúdos, e não na memorização de fórmulas isoladas. Os enunciados costumam vir contextualizados em situações do cotidiano, como contas de consumo, financiamentos, mapas, gráficos de jornais e problemas de logística, exigindo interpretação de texto e leitura de tabelas, gráficos e infográficos antes de qualquer cálculo. Quem domina a leitura do problema já percorre metade do caminho, porque muitas questões se resolvem com raciocínio proporcional e estimativa, sem contas longas.

Os temas mais recorrentes são bem conhecidos. Aritmética e álgebra aparecem em porcentagem, razão e proporção, regra de três, juros simples e compostos e progressões aritméticas e geométricas. Funções, especialmente a afim e a quadrática, modelam tarifas, trajetórias e custos, pedindo análise de gráficos e de pontos de máximo e mínimo. Geometria plana e espacial cobra áreas, volumes, semelhança de triângulos, teorema de Pitágoras e planificações de sólidos, enquanto trigonometria surge em alturas e distâncias inacessíveis. Estatística e probabilidade são presença constante: média, mediana, moda, desvio, leitura de histogramas e cálculo de chances em sorteios e jogos. Análise combinatória, com princípio multiplicativo, arranjos e combinações, completa o núcleo mais cobrado, ao lado de grandezas e medidas, com conversões de unidades e escalas.

A correção usa a Teoria de Resposta ao Item (TRI), que valoriza a coerência do padrão de acertos: acertar as questões fáceis e médias vale mais do que acertar uma difícil chutando e errar as simples. Por isso, a estratégia de simulado deve priorizar garantir os itens acessíveis, administrar o tempo médio de cerca de três minutos por questão, deixar as mais trabalhosas para o fim e treinar cálculo mental e aproximações para ganhar velocidade. Revisar os erros por tema, e não só contar acertos, é o que converte simulado em evolução real de nota.

## Glossário

**TRI (Teoria de Resposta ao Item)** — Modelo de correção do ENEM que considera a dificuldade de cada questão e a coerência dos acertos, penalizando o chute.

**Função afim** — Relação do tipo f(x) = ax + b, cujo gráfico é uma reta; muito usada para modelar tarifas com valor fixo mais valor variável.

**Probabilidade** — Medida da chance de um evento ocorrer, calculada pela razão entre casos favoráveis e casos possíveis.

**Progressão geométrica** — Sequência em que cada termo é o anterior multiplicado por uma constante chamada razão, típica de juros compostos e crescimentos populacionais.

**Mediana** — Valor central de um conjunto de dados ordenados, que divide a amostra ao meio e sofre menos influência de valores extremos que a média.
$pend$ as add) s
where a.id = 'd41708e1-0763-469a-934b-d710efe7a84d'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Sistema Cartesiano 27/04/26
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

O sistema cartesiano é a base para localizar pontos, desenhar formas e transformar objetos em computação gráfica. Ele usa eixos perpendiculares que se cruzam na origem: no plano, o eixo horizontal é o x, ou abscissa, e o vertical é o y, ou ordenada. Cada ponto é representado por um par ordenado (x, y), em que a ordem importa: (3, 2) é diferente de (2, 3). Os sinais das coordenadas indicam o quadrante: x e y positivos no primeiro, x negativo e y positivo no segundo, ambos negativos no terceiro e x positivo com y negativo no quarto.

Na tela do computador, porém, a convenção muda. Em muitas bibliotecas gráficas e no sistema de pixels, a origem fica no canto superior esquerdo, o x cresce para a direita e o y cresce para baixo. Já em ambientes matemáticos e em APIs como OpenGL, a origem costuma ficar no centro ou no canto inferior esquerdo, com y crescendo para cima. Essa diferença explica por que uma imagem pode aparecer invertida verticalmente quando coordenadas são transferidas sem conversão entre sistemas.

Em três dimensões, acrescenta-se o eixo z, responsável pela profundidade, formando coordenadas (x, y, z). A partir daí, transformações como translação, rotação e escala são aplicadas aos pontos para mover, girar ou ampliar objetos. Vetores também são descritos nesse sistema, representando direção e magnitude, essenciais para calcular iluminação, normais de superfícies e movimento. Compreender bem o sistema cartesiano, incluindo origem, orientação dos eixos e unidades, é o passo inicial para evitar erros de posicionamento e para interpretar qualquer cena gráfica, do desenho 2D simples ao modelo 3D interativo.

## Glossário

**Origem** — ponto de cruzamento dos eixos, representado por (0, 0) no plano ou (0, 0, 0) no espaço.

**Abscissa** — coordenada horizontal de um ponto, correspondente ao valor de x.

**Ordenada** — coordenada vertical de um ponto, correspondente ao valor de y.

**Quadrante** — cada uma das quatro regiões do plano delimitadas pelos eixos x e y.

**Vetor** — grandeza com direção e magnitude, representada por componentes nos eixos cartesianos.
$pend$ as add) s
where a.id = 'dbe998de-0bd8-43f3-9cee-fa2c58b6f4e7'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Língua Estrangeira (Inglês e Espanhol)
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

No ENEM, a prova de língua estrangeira cobra principalmente interpretação de textos, não memorização de regras gramaticais isoladas. O candidato escolhe inglês ou espanhol e responde a questões baseadas em textos autênticos: tirinhas, propagandas, letras de música, notícias, poemas, campanhas publicitárias e trechos literários. Por isso, a estratégia central é ler buscando o sentido global, identificar a função do texto (informar, persuadir, criticar, divertir) e relacionar as informações verbais com imagens, título e fonte.

Em inglês, temas recorrentes incluem tecnologia, meio ambiente, direitos humanos, cultura pop, ciência e comportamento. Vocabulário frequente envolve conectores como *however*, *although*, *therefore* e *despite*, que indicam contraste, concessão e consequência. Também aparecem falsos cognatos, como *actually* (na verdade, não "atualmente"), *pretend* (fingir) e *sensible* (sensato). Verbos frasais, pronomes relativos e referência pronominal — saber a que palavra um *it*, *they* ou *this* se refere — costumam decidir a alternativa correta.

Em espanhol, a proximidade com o português ajuda, mas gera armadilhas: *embarazada* significa grávida, *oficina* é escritório, *largo* é comprido e *apellido* é sobrenome. Textos costumam tratar de cultura hispânica, América Latina, literatura, migração e questões sociais. Acentuação, uso de *muy* e *mucho*, e os pronomes *lo*, *la*, *le* aparecem em contexto, quase nunca como pergunta puramente gramatical.

Uma técnica eficiente é ler primeiro o enunciado, sublinhar palavras-chave, depois percorrer o texto procurando sinônimos e paráfrases, pois a resposta certa raramente repete as mesmas palavras do original. Inferir pelo contexto vale mais do que traduzir palavra por palavra. Treinar com provas anteriores, cronometrando o tempo, desenvolve leitura rápida e reconhecimento dos gêneros textuais mais cobrados.

## Glossário

**Cognato** — palavra parecida entre duas línguas com o mesmo significado, como *important* e importante.
**Falso cognato** — palavra parecida na escrita, mas com significado diferente, como *actually*, que significa "na verdade".
**Conector** — palavra que liga ideias e mostra relação de contraste, causa ou consequência, como *however* (no entanto) ou *pero* (mas).
**Inferência** — conclusão que o leitor tira a partir de pistas do texto, mesmo sem estar escrita de forma direta.
**Paráfrase** — reescrita de uma ideia com outras palavras, mantendo o sentido; é assim que as alternativas corretas costumam aparecer.
$pend$ as add) s
where a.id = 'dcafe222-62ce-4345-bdd1-c36559f462b5'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Geografia Geral e do Brasil
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Geografia no ENEM combina natureza e sociedade: o estudante interpreta mapas, gráficos, tabelas e imagens de satélite para explicar fenômenos físicos e humanos. Em Geografia Geral, caem placas tectônicas, vulcanismo e terremotos, clima e massas de ar, relevo, hidrografia, vegetação, fusos horários, cartografia (escala, projeções, coordenadas), globalização, blocos econômicos, conflitos, migrações e questões ambientais como efeito estufa, desmatamento e escassez de água.

No Brasil, é essencial conhecer os domínios morfoclimáticos: Amazônia (floresta equatorial úmida), Cerrado (savana de clima tropical sazonal), Caatinga (semiárido nordestino), Mata Atlântica (floresta tropical úmida, muito devastada), Pampas (campos do Sul) e Pantanal (planície alagável). Também caem os biomas, as bacias hidrográficas (Amazônica, Tocantins-Araguaia, São Francisco, Paraná), os tipos de clima e as massas de ar que atuam no país, como a massa equatorial continental e a polar atlântica, responsável pelas frentes frias.

Na geografia humana brasileira, destacam-se urbanização acelerada, metropolização, favelização, reforma agrária, estrutura fundiária concentrada, agronegócio e fronteira agrícola no Matopiba, industrialização e desconcentração industrial, matriz energética com hidrelétricas, e fontes renováveis como eólica e solar. População envolve transição demográfica, envelhecimento, pirâmides etárias e migrações internas, como o êxodo rural.

Questões ambientais são frequentes: queimadas na Amazônia e no Cerrado, garimpo, poluição de rios, ilhas de calor nas cidades e mudanças climáticas. A dica é sempre relacionar localização, causas e consequências, e ler com atenção a legenda e a escala dos mapas, pois muitas alternativas erradas invertem norte e sul ou confundem dados do gráfico.

## Glossário

**Domínio morfoclimático** — grande região definida pela combinação de relevo, clima, vegetação e solos, como o Cerrado.
**Transição demográfica** — passagem de altas taxas de natalidade e mortalidade para taxas baixas, com envelhecimento da população.
**Matriz energética** — conjunto das fontes de energia usadas por um país, como hidrelétrica, petróleo e solar.
**Ilha de calor** — área urbana mais quente que o entorno, por causa do asfalto, concreto e pouca vegetação.
**Escala cartográfica** — relação entre a distância no mapa e a distância real no terreno.
$pend$ as add) s
where a.id = 'e417b4d9-723f-4131-9779-23b7670ef639'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Biologia
update public.apostilas a
set content = case
      when btrim(coalesce(a.content, '')) = '' then ltrim(s.add)
      else rtrim(a.content) || s.add
    end,
    updated_at = now()
from (select $pend$

---

<!-- pendencias-pack -->

## Resumo de estudo

Para o ENEM, Biologia deve ser estudada de forma integrada, ligando célula, genética, evolução, ecologia e fisiologia a situações do cotidiano, saúde e meio ambiente. A célula é a unidade básica da vida: células procarióticas, como as bactérias, não têm núcleo organizado, enquanto as eucarióticas possuem organelas membranosas, como mitocôndrias, responsáveis pela respiração celular, e cloroplastos, onde ocorre a fotossíntese nas plantas. Membrana plasmática, transporte de substâncias, enzimas e metabolismo aparecem com frequência em questões sobre alimentação, medicamentos e doenças.

Na genética, é essencial dominar DNA, RNA, síntese de proteínas, leis de Mendel, cruzamentos, herança ligada ao sexo, mutações e biotecnologia. O ENEM costuma cobrar interpretação de heredogramas, probabilidade em cruzamentos e aplicações como transgênicos, clonagem, vacinas e testes de DNA, sempre pedindo análise de benefícios e riscos. A evolução conecta esses temas: seleção natural, adaptação, especiação e evidências fósseis explicam a diversidade dos seres vivos, em contraste com ideias fixistas.

Em ecologia, os temas mais recorrentes são cadeias e teias alimentares, fluxo de energia, ciclos biogeoquímicos, relações ecológicas, sucessão, biomas brasileiros, poluição, efeito estufa e conservação. Na fisiologia humana e animal, destacam-se sistemas digestório, respiratório, circulatório, excretor, nervoso e endócrino, além de imunidade, vacinação e doenças causadas por vírus, bactérias, protozoários e vermes. A estratégia de estudo é resolver questões comentadas, identificar o comando da pergunta, eliminar alternativas absurdas e revisar os conceitos por mapas mentais, priorizando interpretação de gráficos, tabelas e experimentos, formato típico da prova.

## Glossário

**Mitocôndria** — organela responsável pela respiração celular e pela produção de energia em forma de ATP.

**Fotossíntese** — processo em que plantas e algas usam luz, água e gás carbônico para produzir glicose e liberar oxigênio.

**Seleção natural** — mecanismo evolutivo em que indivíduos com características vantajosas têm maior chance de sobreviver e se reproduzir.

**Heredograma** — esquema que representa a herança de uma característica ao longo das gerações de uma família.

**Cadeia alimentar** — sequência de seres vivos em que cada um serve de alimento para o seguinte, transferindo energia.
$pend$ as add) s
where a.id = 'f8807367-3f5e-4009-aa07-c0affe64a0ac'::uuid
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and coalesce(a.content, '') not ilike '%pendencias-pack%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

-- Pós-checagem: deve voltar 0 (todas as 56 com glossário/termos em content ou páginas)
select count(*) as apostilas_sem_glossario_depois
from public.apostilas a
where a.id in (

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
  and coalesce(a.content, '') not ilike '%glossário%'
  and coalesce(a.content, '') not ilike '%termos%'
  and not exists (
    select 1 from public.apostila_pages p
    where p.apostila_id = a.id
      and ((coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%glossário%'
        or (coalesce(p.title, '') || ' ' || coalesce(p.content, '')) ilike '%termos%')
  );

