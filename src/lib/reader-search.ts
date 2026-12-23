/**
 * Busca dentro da apostila (leitor): título, capítulo, módulo E corpo,
 * sem exigir acento e com símbolos tratados literalmente.
 *
 * Antes o corpo passava por um plainText que apagava `#>*_`~|` — então
 * "Algoritmo A*" (no conteúdo: `**Algoritmo A***`) virava "Algoritmo A"
 * e a busca por "A*", "C#" ou "x<y" nunca encontrava nada. Agora só os
 * marcadores de formatação (negrito/itálico/link/cabeçalho/tag HTML
 * conhecida) são removidos; o símbolo que é conteúdo fica.
 */

export interface SearchablePart {
  id: string;
  title: string;
  chapterTitle?: string;
  moduleTitle?: string;
  content?: string;
}

export interface ReaderSearchHit<T extends SearchablePart> {
  part: T;
  /** Trecho do corpo em volta da ocorrência (texto puro). */
  snippet: string;
  /** [início, fim) da ocorrência dentro do snippet, para <mark>. */
  matchRange: [number, number] | null;
  occurrences: number;
}

/** Tags HTML reais: só elas são removidas — "x<y" não é tag e fica. */
const HTML_TAG =
  /<\/?(?:a|abbr|article|aside|audio|b|blockquote|br|caption|code|dd|del|details|div|dl|dt|em|figcaption|figure|footer|h[1-6]|header|hr|i|iframe|img|input|ins|kbd|label|li|main|mark|nav|ol|p|picture|pre|q|s|section|small|source|span|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|u|ul|video|wbr)\b[^>]*>/gi;

const ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&(lt|gt|amp|quot|apos|nbsp);/g, (_, name) => ENTITIES[name]);
}

/**
 * Texto puro do corpo: sem tags HTML nem marcadores de markdown,
 * mas preservando símbolos que são conteúdo (A*, C++, C#, x<y, a|b).
 */
export function plainText(content: string): string {
  // Trechos literais (código e escapes \*) ficam protegidos enquanto os
  // marcadores de formatação são removidos, e voltam no fim.
  const literals: string[] = [];
  const protect = (text: string) => {
    literals.push(text);
    return `\uE000${literals.length - 1}\uE001`;
  };

  let s = content || '';
  s = s.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => ` ${protect(code)} `);
  s = s.replace(/`([^`\n]+)`/g, (_, code) => protect(code));
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, (_, ch) => protect(ch));

  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(HTML_TAG, ' ');
  s = decodeEntities(s);

  // Imagem/link viram o texto visível.
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // Marcadores de bloco no início da linha (cabeçalho, citação, lista).
  s = s
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, ' ')
    .replace(/^[ \t]{0,3}>[ \t]?/gm, ' ')
    .replace(/^[ \t]*[-+*][ \t]+/gm, ' ')
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, ' ')
    // Linha separadora de tabela (|---|---|) sai; pipe de conteúdo fica.
    .replace(/^[ \t]*\|?[ \t:|-]*-{2,}[ \t:|-]*$/gm, ' ')
    // Pipe espaçado é separador de célula; "a|b" colado é conteúdo.
    .replace(/[ \t]\|[ \t]/g, ' ');

  // Ênfase: remove só o par de marcadores, mantendo o miolo (inclusive
  // símbolo literal dentro dele: **Algoritmo A*** -> "Algoritmo A*").
  for (let pass = 0; pass < 3; pass++) {
    const before = s;
    s = s
      .replace(/\*\*([^*]+?)\*\*/g, '$1')
      .replace(/__([^_]+?)__/g, '$1')
      .replace(/~~([^~]+?)~~/g, '$1')
      // Itálico simples só com flancos de verdade: "*texto*" sai,
      // "2 * 3" e "A* e B*" (multiplicação/símbolo) ficam.
      .replace(/(?<![\p{L}\p{N}])\*([^\s*](?:[^*]*?[^\s*])?)\*(?![\p{L}\p{N}])/gu, '$1')
      .replace(/(?<![\p{L}\p{N}_])_([^\s_](?:[^_]*?[^\s_])?)_(?![\p{L}\p{N}_])/gu, '$1');
    if (s === before) break;
  }

  s = s.replace(/\uE000(\d+)\uE001/g, (_, i) => literals[Number(i)] ?? '');
  return s.replace(/\s+/g, ' ').trim();
}

const isSymbol = (ch: string) => !/[\p{L}\p{N}\s]/u.test(ch);

/**
 * Normalização para comparar busca e texto: sem acento, minúsculas e
 * sem espaço colado em símbolo — "x < y", "x<y" e "A *" encontram o
 * mesmo trecho. `map[i]` é o índice original do i-ésimo caractere
 * normalizado, para destacar a ocorrência no texto de verdade.
 */
export function normalizeForSearch(text: string): { norm: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const stripped = text[i]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const ch of stripped) {
      chars.push(ch);
      map.push(i);
    }
  }

  const normChars: string[] = [];
  const normMap: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      const prev = normChars[normChars.length - 1];
      let next = '';
      for (let j = i + 1; j < chars.length; j++) {
        if (!/\s/.test(chars[j])) {
          next = chars[j];
          break;
        }
      }
      // Espaço repetido ou colado em símbolo não distingue busca.
      if (!prev || !next || prev === ' ' || isSymbol(prev) || isSymbol(next)) continue;
      normChars.push(' ');
      normMap.push(map[i]);
      continue;
    }
    normChars.push(ch);
    normMap.push(map[i]);
  }
  return { norm: normChars.join(''), map: normMap };
}

export function searchReaderParts<T extends SearchablePart>(
  parts: T[],
  query: string,
  limit = 20,
): ReaderSearchHit<T>[] {
  const q = normalizeForSearch(query.trim()).norm;
  if (q.length < 2) return [];
  const hits: ReaderSearchHit<T>[] = [];
  for (const part of parts) {
    const titleHit = normalizeForSearch(
      `${part.title} ${part.chapterTitle || ''} ${part.moduleTitle || ''}`,
    ).norm.includes(q);
    const body = plainText(part.content || '');
    const { norm: bodyNorm, map } = normalizeForSearch(body);
    const firstIdx = bodyNorm.indexOf(q);
    if (!titleHit && firstIdx === -1) continue;
    let occurrences = 0;
    if (firstIdx !== -1) {
      let i = firstIdx;
      while (i !== -1 && occurrences < 999) {
        occurrences++;
        i = bodyNorm.indexOf(q, i + q.length);
      }
    }
    let snippet = '';
    let matchRange: [number, number] | null = null;
    if (firstIdx !== -1) {
      const matchStart = map[firstIdx];
      const matchEnd = map[firstIdx + q.length - 1] + 1;
      const start = Math.max(0, matchStart - 60);
      const end = Math.min(body.length, matchEnd + 80);
      snippet = `${start > 0 ? '…' : ''}${body.slice(start, end)}${end < body.length ? '…' : ''}`;
      const offset = (start > 0 ? 1 : 0) + (matchStart - start);
      matchRange = [offset, offset + (matchEnd - matchStart)];
    }
    hits.push({ part, snippet, matchRange, occurrences });
    if (hits.length >= limit) break;
  }
  return hits;
}
