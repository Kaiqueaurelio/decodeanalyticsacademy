# Sincronização de versões

## Fonte única

O **GitHub é a fonte única** do código da Decode Analytics Academy:

- Repositório: `Kaiqueaurelio/decodeanalyticsacademy`
- Branch oficial: `main`
- Produção (domínio oficial): https://decodeanalyticsacademy.linkpc.net
  (Render, publicando da `main`)
- Paralelo: https://decodeanalyticsacademy.vercel.app (Vercel, projeto
  `decodeanalyticsacademy`, publicando da mesma `main`)
- Legado em saída: https://decodeanalyticsacademy.lovable.app (Lovable) —
  não é fonte de nada; ver `docs/saida-lovable.md`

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

## Estado do Lovable (legado em saída — ver docs/saida-lovable.md)

Registro histórico de 05/12/2026, mantido para contexto:

- Publicado em `b8fc2460`, divergente da `main`.
- O workspace do Lovable está sem créditos, então edições por mensagem
  falham e são desfeitas. Não publique nada nele nesse estado: isso só
  republicaria a versão antiga.
- Commit alvo: o HEAD atual da `main` no GitHub (versão unificada a partir
  de `8744581`, PR #18, que já incorporou o que só existia no Lovable:
  admin de alunos, `/revisao`, fallback de provedores da Ella e remoção do
  selo fictício de alunos online).

Quando houver créditos ou a integração com o GitHub for reconectada no
editor do Lovable:

1. Sincronize o projeto do Lovable com o repositório
   `Kaiqueaurelio/decodeanalyticsacademy`, branch `main`, no HEAD atual.
2. Confira arquivos-chave (rota `/aulas-em-video`, redirect
   `/apostila/:id`, admin de alunos) antes de publicar.
3. Publique mantendo o nome `decodeanalyticsacademy`.
4. Abra `/version.json` nos dois endereços e confirme o mesmo `commit`.
5. Atualize esta seção com o novo estado.

## Regras para não divergir de novo

- Mudanças feitas dentro do Lovable precisam voltar para o GitHub via PR
  antes de serem consideradas oficiais.
- Se os dois endereços divergirem, a `main` do GitHub vence.
- Branches e PRs antigos (`lovable-sync`, PR #14, PR #10, PR #9) são
  históricos; não os mergeie sem revisar contra a `main` atual.
