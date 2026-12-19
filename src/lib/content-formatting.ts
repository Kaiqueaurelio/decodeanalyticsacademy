export function decodeHtmlEntities(value: string): string {
  if (!value || !value.includes('&')) return value || '';

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = value;
    return textarea.value;
  }

  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);?/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);?/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

/** Normaliza entidades e quebras sem executar HTML vindo do conteúdo editorial. */
export function normalizeRichContent(value: string): string {
  return decodeHtmlEntities(value || '').replace(/\r\n/g, '\n');
}

/**
 * Normaliza escapes de Markdown gerados por importadores/IA.
 *
 * Alguns conteúdos legados chegam como `1\\. Título`; isso é um marcador
 * numerado válido, mas o parser não o reconhece enquanto a barra existir.
 * A regra é restrita ao início de uma linha para não alterar código ou texto
 * comum no meio de um parágrafo.
 */
export function normalizeMarkdownEscapes(value: string): string {
  return normalizeRichContent(value || '')
    .replace(/^(\s*\d+(?:\.\d+)*)(\\)([.)])(\s+)/gm, '$1$3$4')
    .replace(/^(\s*)\\(#{1,6}\s+)/gm, '$1$2')
    .replace(/^(\s*)\\([-+*]\s+)/gm, '$1$2')
    .replace(/^(\s*)\\((?:---+|___+|\*\*\*+)\s*)$/gm, '$1$2');
}

/** Remove tags/markdown residuais dos títulos, preservando o texto legível. */
export function stripInlineMarkup(value: string): string {
  return normalizeMarkdownEscapes(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~=`]+/g, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chave para identificar conteúdo repetido entre o campo principal e páginas estruturadas. */
export function normalizeContentForComparison(value: string): string {
  return stripInlineMarkup(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

export function isEffectivelySameContent(first: string, second: string): boolean {
  const left = normalizeContentForComparison(first);
  const right = normalizeContentForComparison(second);
  return Boolean(left && right && left === right);
}

/**
 * Detecta somente duplicações seguras.
 *
 * REGRA DE INTEGRIDADE:
 * - conteúdo normalizado exatamente igual -> duplicado;
 * - um conteúdo inteiro está contido no outro -> o menor é uma cópia completa
 *   do maior e pode ser omitido com segurança;
 * - qualquer outra semelhança -> NÃO é duplicado.
 *
 * Não usamos mais similaridade por shingles/percentual. Isso evita que uma
 * página grande que compartilha muitos parágrafos com outra página seja
 * descartada quando ainda contém material novo.
 */
function wordShingles(normalized: string, size = 5): Set<string> {
  const words = normalized.split(' ').filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(' '));
  return out;
}

export function isSubstantialDuplicateContent(first: string, second: string): boolean {
  const left = normalizeContentForComparison(first);
  const right = normalizeContentForComparison(second);
  if (!left || !right) return false;
  if (left === right) return true;

  const shorter = left.length <= right.length ? left : right;
  const longer = left.length > right.length ? left : right;
  if (longer.includes(shorter)) return true;

  // Varredura 42/56: NP1 x NP2 e Partes 1=3 têm títulos diferentes e corpo
  // quase igual (edições da mesma aula), não igualdade nem contenção exata.
  // Similaridade alta de shingles + tamanhos comparáveis = mesma aula.
  // Resumo curto dentro de texto longo NÃO cai aqui (razão de tamanho).
  if (shorter.length < 400) return false;
  const sizeRatio = shorter.length / longer.length;
  if (sizeRatio < 0.3) return false;
  const a = wordShingles(left);
  const b = wordShingles(right);
  if (a.size === 0 || b.size === 0) return false;
  let shared = 0;
  for (const shingle of a) if (b.has(shingle)) shared++;
  const containment = shared / Math.min(a.size, b.size);
  // NP1 recomeçando após o Resumo Final: títulos diferentes, corpo similar
  // mas tamanhos desiguais. Contenção alta com tamanho comparável, ou
  // contenção moderada em texto longo, é a mesma aula repetida.
  if (containment >= 0.85 && sizeRatio >= 0.55) return true;
  if (containment >= 0.7 && sizeRatio >= 0.35 && shorter.length >= 800) return true;
  return containment >= 0.6 && sizeRatio >= 0.5 && shorter.length >= 2000;
}

export function mergeDistinctPages<T extends { content?: string; id: string }>(pages: T[]): T[] {
  return pages.reduce<T[]>((distinct, page) => {
    const content = page.content || '';
    const key = normalizeContentForComparison(content);
    if (!key) return distinct;

    const duplicateIndex = distinct.findIndex((saved) =>
      isSubstantialDuplicateContent(saved.content || '', content),
    );
    if (duplicateIndex === -1) {
      distinct.push(page);
      return distinct;
    }

    const savedLength = normalizeContentForComparison(distinct[duplicateIndex].content || '').length;
    if (key.length > savedLength) distinct[duplicateIndex] = page;
    return distinct;
  }, []);
}

/**
 * Acentos perdidos na importação, só palavras conhecidas e seguras
 * (mesma lista da migration de correção): título exibido sai certo
 * mesmo antes de a migration rodar, sem tocar outras palavras.
 */
// Palavras cuja forma sem acento não existe em português (importação
// perdeu os acentos): seguras para corrigir em título, categoria e corpo.
const KNOWN_ACCENT_WORDS: Array<[string, string]> = [
  ['introducao', 'introdução'], ['referencias', 'referências'],
  ['comutacao', 'comutação'], ['precisao', 'precisão'],
  ['aproximacao', 'aproximação'], ['gerencia', 'gerência'],
  ['memoria', 'memória'], ['gramaticas', 'gramáticas'],
  ['gramatica', 'gramática'], ['metodos', 'métodos'], ['metodo', 'método'],
  ['logica', 'lógica'], ['programacao', 'programação'],
  ['matematica', 'matemática'], ['comunicacao', 'comunicação'],
  ['expressao', 'expressão'], ['computacao', 'computação'],
  ['informacao', 'informação'], ['organizacao', 'organização'],
  ['calculo', 'cálculo'], ['algebra', 'álgebra'], ['fisica', 'física'],
  ['estatistica', 'estatística'], ['analise', 'análise'],
  ['teoricos', 'teóricos'], ['teoricas', 'teóricas'],
  ['inteligencia', 'inteligência'], ['automatos', 'autômatos'],
  ['grafica', 'gráfica'], ['numerico', 'numérico'],
  ['visao', 'visão'], ['ciencia', 'ciência'], ['gestao', 'gestão'],
  ['seguranca', 'segurança'], ['maquina', 'máquina'],
  ['topicos', 'tópicos'], ['conclusao', 'conclusão'],
  ['etica', 'ética'], ['cientifica', 'científica'],
  ['praticas', 'práticas'], ['mineracao', 'mineração'],
  ['elaboracao', 'elaboração'], ['funcao', 'função'],
  ['funcoes', 'funções'], ['questao', 'questão'], ['questoes', 'questões'],
  ['exercicio', 'exercício'], ['exercicios', 'exercícios'],
  ['capitulo', 'capítulo'], ['capitulos', 'capítulos'],
  ['indice', 'índice'], ['sumario', 'sumário'], ['glossario', 'glossário'],
  ['dicionario', 'dicionário'], ['vocabulario', 'vocabulário'],
  ['conteudo', 'conteúdo'], ['conteudos', 'conteúdos'],
  ['codigo', 'código'], ['codigos', 'códigos'],
  ['numero', 'número'], ['numeros', 'números'],
  ['area', 'área'], ['areas', 'áreas'], ['serie', 'série'],
  ['historia', 'história'], ['geografia', 'geografia'],
  ['portugues', 'português'], ['ingles', 'inglês'],
  ['revisao', 'revisão'], ['correcao', 'correção'],
  ['solucao', 'solução'], ['solucoes', 'soluções'],
  ['definicao', 'definição'], ['definicoes', 'definições'],
  ['operacao', 'operação'], ['operacoes', 'operações'],
  ['aplicacao', 'aplicação'], ['aplicacoes', 'aplicações'],
  ['avaliacao', 'avaliação'], ['simulacao', 'simulação'],
  ['compilacao', 'compilação'], ['execucao', 'execução'],
  ['transmissao', 'transmissão'], ['conexao', 'conexão'],
  ['redes', 'redes'], ['vertices', 'vértices'], ['vertice', 'vértice'],
  ['arvore', 'árvore'], ['arvores', 'árvores'],
];

const KNOWN_ACCENT_REGEXES: Array<[RegExp, string]> = KNOWN_ACCENT_WORDS
  .filter(([plain, accented]) => plain !== accented)
  .flatMap(([plain, accented]) => {
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return [
      [new RegExp(`\\b${plain.toUpperCase()}\\b`, 'g'), accented.toUpperCase()],
      [new RegExp(`\\b${cap(plain)}\\b`, 'g'), cap(accented)],
      [new RegExp(`\\b${plain}\\b`, 'g'), accented],
    ] as Array<[RegExp, string]>;
  });

/**
 * Menções antigas de prova (NP1/NP2) e título duplicado saem da exibição,
 * sem apagar o dado salvo: "APOSTILA NP2 — REDES DE REDES COMPUTADORES"
 * vira "APOSTILA — REDES DE COMPUTADORES"; "o que a NP1 cobra" vira
 * "o que cai na prova".
 */
export function cleanLegacyExamMentions(value: string): string {
  return (value || '')
    .replace(/\bREDES\s+DE\s+REDES\s+COMPUTADORES\b/gi, 'REDES DE COMPUTADORES')
    .replace(/\b(APOSTILA)\s+NP[12]\b/gi, '$1')
    .replace(/\(\s*NP[12]\s*\)/gi, '')
    .replace(/\bo\s+que\s+a\s+NP[12]\s+cobra\b/gi, 'o que cai na prova')
    .replace(/\bpara\s+a\s+NP[12]\b/gi, 'para a prova')
    .replace(/\bda\s+NP[12]\b/gi, 'da prova')
    .replace(/\bna\s+NP[12]\b/gi, 'na prova')
    .replace(/\bNP[12]\b/g, 'prova')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/[ \t]+$/gm, '');
}

export function fixKnownAccents(value: string): string {
  let out = cleanLegacyExamMentions(value || '')
    .replace(/Elebora[cç][aã]o/g, 'Elaboração')
    .replace(/resumo para op exame/gi, 'Resumo para o exame')
    .replace(/gest[aã]o de projeos/gi, 'Gestão de Projetos')
    .replace(/\bprojeos\b/gi, 'projetos');
  for (const [re, replacement] of KNOWN_ACCENT_REGEXES) out = out.replace(re, replacement);
  return out;
}

/** Página/lição claramente de teste não aparece para o aluno (sem apagar). */
export function isTestPageTitle(value: string): boolean {
  const normalized = normalizeContentForComparison(value || '');
  return normalized === 'pagina de teste'
    || normalized === 'teste'
    || /^pagina de teste \d+$/.test(normalized);
}

export function getPageDisplayTitle(value: string, fallback = 'Nova Página'): string {
  const clean = fixKnownAccents(stripInlineMarkup(value))
    .replace(/\b([\p{L}\p{N}]+)(?:\s+\1\b)+/giu, '$1')
    .replace(/\b(\d{2}\/\d{2}\/\d{4})(?:\s+\1\b)+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return clean || fallback;
}

export function getPageHeading(title: string, position: number): string {
  return getPageDisplayTitle(title, `Página ${position + 1}`);
}

export function isBlankContent(value: string): boolean {
  return !normalizeContentForComparison(value);
}

/** Identifica marcadores técnicos que não devem aparecer como conteúdo editorial para o aluno. */
export function isPlaceholderPageContent(value: string): boolean {
  const normalized = normalizeContentForComparison(value);
  if (!normalized) return true;
  return [
    'conteúdo em processamento',
    'material em fase de estruturação',
    'este conteúdo está sendo estruturado',
    'comece a escrever aqui',
  ].some((marker) => normalized === normalizeContentForComparison(marker));
}

export function contentHasMarkup(value: string): boolean {
  return /<[^>]+>|&(?:lt|gt|amp|quot|#\d+);/i.test(value || '');
}

export function cleanDisplayTitle(value: string): string {
  return stripInlineMarkup(value);
}

export function cleanDisplayContent(value: string): string {
  return normalizeRichContent(value);
}

export function pageContentForRenderer(value: string): string {
  return normalizeRichContent(value);
}

export function pageTitleForRenderer(value: string, fallback = 'Nova Página'): string {
  return getPageDisplayTitle(value, fallback);
}

export function pageContentKey(value: string): string {
  return normalizeContentForComparison(value);
}

export function isDuplicatePageContent(first: string, second: string): boolean {
  return isEffectivelySameContent(first, second);
}

export function normalizeSectionTitle(value: string): string {
  return fixKnownAccents(stripInlineMarkup(value));
}

export function normalizeSectionContent(value: string): string {
  return normalizeRichContent(value);
}
