# Gramáticas geram linguagens produzindo cadeias 23/04/26

Material de revisão com resumo de estudo e glossário dos principais termos.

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

---

Material de revisão da Decode Analytics Academy.
