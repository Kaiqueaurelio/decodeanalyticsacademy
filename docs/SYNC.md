# Sincronização de versões

## Fonte única

O **GitHub é a fonte única** do código da Decode Analytics Academy:

- Repositório: `Kaiqueaurelio/decodeanalyticsacademy`
- Branch oficial: `main`
- Produção (domínio oficial): https://decodeanalyticsacademy.linkpc.net
  (Render, publicando da `main`)
- Paralelo: https://decodeanalyticsacademy.vercel.app (Vercel, projeto
  `decodeanalyticsacademy`, publicando da mesma `main`)
- Lovable: saída concluída em 21/12/2026 (ver `docs/saida-lovable.md`);
  não é fonte de nada nem hospeda produção.

Nenhuma hospedagem deve receber correções exclusivas. Toda mudança entra
primeiro no GitHub, pela `main`, e as hospedagens publicam esse mesmo commit.

## Como publicar (fluxo oficial)

1. Crie uma branch a partir da `main`.
2. Abra um pull request para a `main` e aguarde o CI (`validate`) ficar verde.
3. Faça o merge do PR (merge commit). **Não faça push direto na `main`.**
4. A Vercel publica automaticamente o merge commit em produção.

Histórico: commits diretos na `main` geraram deployments `BLOCKED` na
Vercel pela exigência de commits verificados (ex.: `7f5361a`, `dd23a3f`,
`092cc71`, `ab0d9c3`, `0f57738`), enquanto merges de PR foram publicados
(`READY`). Em 05/12/2026, a opção **Require Verified Commits** foi
desativada no projeto `decodeanalyticsacademy` na Vercel
(Settings > Git > Git Commits: de "Inherit from Team (Enabled)" para
"Disabled" em nível de projeto, confirmado após recarregar), por decisão
do dono do projeto. Mesmo assim, o fluxo via PR continua sendo o oficial,
porque garante CI verde e revisão antes de publicar.

## Como conferir a versão em cada endereço

Cada build publica um arquivo público de versão:

- https://decodeanalyticsacademy.linkpc.net/version.json (identificador
  local da Render; comparar pelo `builtAt`)
- https://decodeanalyticsacademy.vercel.app/version.json

O campo `commit` deve ser igual ao HEAD da `main` no GitHub. Se um endereço
mostrar outro commit (ou não tiver o arquivo), ele está fora de sincronia e
precisa republicar a partir da `main` — nunca o contrário.

## Lovable (saída concluída em 21/12/2026)

A Academy funciona sem a Lovable: site na Render (domínio oficial) e na
Vercel em paralelo, banco/login/funções no Supabase, publicação das
funções e migrações pela integração GitHub do Supabase a partir da
`main`. Origens, selo e tolerâncias de asset da Lovable foram removidos
do código na etapa final. Registro completo em `docs/saida-lovable.md`.

## Regras para não divergir de novo

- Nenhuma mudança entra fora do GitHub: a `main` é a única fonte.
- Se os dois endereços divergirem, a `main` do GitHub vence.
- Branches e PRs antigos da era Lovable são históricos; não os mergeie
  sem revisar contra a `main` atual.
