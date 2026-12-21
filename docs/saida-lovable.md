# Saída da Lovable — plano em etapas

Objetivo: a Decode Analytics Academy funcionar 100% sem a Lovable, sem perder
aluno, apostila, progresso ou domínio, e sem quebrar nada no caminho.
Cada etapa tem validação própria; se uma etapa não fechar, para-se nela e
nada das etapas anteriores precisa ser desfeito.

## O que já está fora da Lovable (provado em 21/12/2026)

- **Código:** GitHub `Kaiqueaurelio/decodeanalyticsacademy`, branch `main`,
  fonte única (ver `docs/SYNC.md`).
- **Site em produção:** Render com o domínio oficial
  `decodeanalyticsacademy.linkpc.net` e Vercel em paralelo
  (`decodeanalyticsacademy.vercel.app`), ambos publicando da `main`.
- **Banco, login e arquivos:** Supabase `wxkkpjpqyrygglbuogsd`, com migrations
  e Edge Functions versionadas neste repositório.
- **IA da Ella:** somente NVIDIA (chave no segredo `NVIDIA_API_KEY` do
  Supabase). As reservas Google/Lovable foram removidas em 15/12/2026 e
  nenhuma chave delas é lida pelo código.
- **MCP:** implementação própria em `supabase/functions/mcp/index.ts`
  (JSON-RPC, OAuth do Supabase, RLS pelo token do usuário), sem biblioteca
  da Lovable. As definições das 8 ferramentas ficam em `src/lib/mcp/tools`.

## Etapa 1 — preparação no código (feita em 21/12/2026)

- Plugins de desenvolvimento da Lovable removidos do build; configuração
  Playwright comum no lugar da configuração órfã.
- Domínio oficial adicionado ao CORS das Edge Functions
  (`supabase/functions/_shared/cors.ts`) e às origens confiáveis do
  `src/main.tsx`. **Atenção:** o CORS só passa a valer depois que as Edge
  Functions forem republicadas (workflow manual ou painel do Supabase);
  mudar o arquivo no GitHub não republica função sozinho.
- Textos corrigidos: o banco é Supabase (não “Lovable Cloud”) e a IA é
  somente NVIDIA.
- Guarda de teste (`src/test/saida-lovable.test.ts`) contra novas
  referências funcionais à Lovable fora de docs históricos e da pasta
  `.lovable/`.

Validação: typecheck, suíte completa e build verdes; site abrindo nos dois
endereços. Volta atrás: reverter o commit da etapa no GitHub; produção volta
sozinha no próximo deploy.

## Etapa 2 — rota de publicação do servidor (passo do Kaique, uma vez)

O workflow manual `.github/workflows/supabase-deploy.yml` já existe
(ver `docs/supabase-deploy-runbook.md`). Falta criar os 3 segredos no
GitHub — **sem mandar nenhum valor por chat**:

1. Supabase → foto/avatar da conta → **Account → Access Tokens →
   Generate new token**; copiar o token (só aparece uma vez).
2. GitHub, repositório `decodeanalyticsacademy` → **Settings → Secrets and
   variables → Actions → New repository secret**, criar:
   - `SUPABASE_ACCESS_TOKEN` — o token do passo 1;
   - `SUPABASE_PROJECT_ID` — o ref do projeto Supabase;
   - `SUPABASE_DB_PASSWORD` — a senha do banco (se não lembrar:
     Supabase → Project Settings → Database → Reset database password; o
     app usa a API, não essa senha, então resetar não quebra o site).
3. Avisar que criou.

Validação: disparar o workflow uma vez para um alvo pequeno (ex.:
`ella-chat`), conferir a data de deploy no painel do Supabase e a Ella
respondendo logada. Volta atrás: apagar os segredos no GitHub; nada mais
muda.

Inventário de segredos por nome (valores nunca neste documento):

- GitHub Actions: os 3 acima.
- Supabase Edge Secrets: `NVIDIA_API_KEY`, `SUPABASE_URL`,
  `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `ELLA_CONFIRMATION_SECRET`, `FIRECRAWL_API_KEY`, `PHOTOROOM_API_KEY`,
  `INTERNAL_SEED_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
  `VAPID_SUBJECT`, `ENABLE_FIX_USER_LOGIN`, `FIX_USER_LOGIN_EMAIL`,
  `FIX_USER_LOGIN_RA`. Conferir no painel se `GOOGLE_AI_API_KEY` /
  `LOVABLE_API_KEY` antigas ainda existem para apagar — o código não as lê.
- Vercel e Render (variáveis públicas do site): `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` (opcional),
  `VITE_BUILD_VERSION` (opcional).

## Etapa 3 — republicar as Edge Functions pela rota nova

Com os segredos criados, republicar as funções (incluindo `mcp` e o CORS
novo) pelo workflow e provar: Ella respondendo logada, MCP listando as
8 ferramentas com usuário autenticado, simulado gerando.

Validação: prova logada item a item. Volta atrás: as funções anteriores
continuam no ar até o deploy novo concluir; se algo falhar, o painel do
Supabase mostra o erro e a versão anterior segue valendo.

## Etapa 4 — desconexão final (confirmação separada do Kaique)

Só depois das etapas 1–3 validadas:

1. Remover as origens da Lovable do CORS e do `src/main.tsx`, o CSS que
   esconde o selo, as tolerâncias de asset antigas e a pasta `.lovable/`
   (o conteúdo útil já está no GitHub).
2. No painel da Lovable, desconectar a integração com o GitHub.
3. Só então apagar o projeto na Lovable.
4. Prova final: visitante, aluno logado e Administração nos dois
   endereços, com o domínio oficial na barra.

Validação: os dois endereços servindo a `main` e tudo funcionando sem a
Lovable existir. Volta atrás até o passo 2: reconectar a integração;
depois de apagar o projeto lá, a volta seria recriar — por isso esta etapa
exige confirmação separada e prova das anteriores.

## O que não fazer

- Não apagar o projeto na Lovable antes da etapa 4.
- Não tratar push na `main` como publicação de Edge Function/migration.
- Não mandar valor de segredo por chat.
