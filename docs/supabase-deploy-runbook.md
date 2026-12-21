# Deploy do Supabase — runbook

## Por que isso existe

Publicar o site na Vercel/Render **não** publica as Edge Functions nem
as migrations do Supabase. Em 19–20/12/2026 a função `ella-chat`
antiga ficou no ar por dias gerando timeout porque as correções só
estavam no GitHub. Este runbook fecha esse buraco com um deploy
manual, disparado por pessoa, sem rodar sozinho em push.

Workflow: `.github/workflows/supabase-deploy.yml` (aba **Actions** do
GitHub → **Deploy Supabase (manual)** → **Run workflow**).

## Passo que só o Kaique pode fazer (uma vez)

Criar os segredos no GitHub. Nenhum valor vai para o código nem para
o chat.

1. No Supabase: foto/avatar da conta → **Account** → **Access
   Tokens** → **Generate new token**. Copie o token (ele só aparece
   uma vez).
2. No GitHub, no repositório `decodeanalyticsacademy`:
   **Settings → Secrets and variables → Actions → New repository
   secret**, e crie:
   - `SUPABASE_ACCESS_TOKEN` — o token do passo 1.
   - `SUPABASE_PROJECT_ID` — `wxkkpjpqyrygglbuogsd`
   - `SUPABASE_DB_PASSWORD` — a senha do banco do projeto (a mesma
     definida na criação; se não lembrar, Supabase → **Project
     Settings → Database → Reset database password**. Atenção:
     resetar troca a senha para todo mundo que usa conexão direta;
     o app usa a API, não a senha do banco, então não quebra o site.)
3. Pronto. Sem esses segredos o workflow falha na primeira checagem
   dizendo qual falta — ele não deploya nada pela metade.

## Como deployar

1. GitHub → **Actions** → **Deploy Supabase (manual)** → **Run
   workflow**.
2. Escolha o alvo:
   - `ella-chat` — só a função da Ella (o caso mais comum).
   - `generate-weekly-simulado` — só a função do simulado.
   - `functions-all-except-mcp` — todas as functions do repo, menos
     `mcp` (bundle acima do limite de deploy, erro 413 conhecido).
   - `migrations` — aplica as migrations pendentes (`db push`).
   - `migrations-and-ella-chat` — migrations e depois a Ella.
3. Aguarde o job ficar verde. Se ficar vermelho, leia o passo que
   falhou; não rode de novo sem entender o erro (migration aplicada
   pela metade precisa de conferência no banco).

## Checklist pós-deploy (antes de anunciar)

- [ ] Painel do Supabase → **Edge Functions** → função deployada:
      data/hora do último deploy é a de agora.
- [ ] Logs da função sem erro novo nos primeiros minutos.
- [ ] Teste logado no app: perguntar algo curto para a Ella
      (ex.: “O que é DNS? Uma frase.”) e confirmar resposta rápida.
- [ ] Se foi migration: conferir no **SQL Editor** o objeto criado
      (tabela/RPC) com uma consulta de leitura.
- [ ] `/version.json` do site continua na versão esperada (deploy do
      Supabase não muda o site).

## Limites honestos

- Enquanto os segredos não existirem, **não** está automático: o
  caminho continua sendo SQL Editor/painel do Supabase, como foi
  feito na liga da semana em 20/12/2026.
- O workflow é manual de propósito. Transformar em automático a
  cada push é uma decisão separada, com risco de migration quebrada
  ir direto para produção.
- `mcp` continua sem deploy por esse caminho (tamanho do bundle).
