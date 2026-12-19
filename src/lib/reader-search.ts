/**
 * Busca dentro da apostila (leitor): título, capítulo, módulo E corpo,
 * sem exigir acento. Antes só olhava títulos com includes() cru —
 * "comutacao" não achava "Comutação" e termo do corpo não achava nada.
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

const stripAccents = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texto puro do corpo: sem tags/markdown, espaços colapsados. */
export function plainText(content: string): string {
  return (content || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#>*_`~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchReaderParts<T extends SearchablePart>(
  parts: T[],
  query: string,
  limit = 20,
): ReaderSearchHit<T>[] {
  const q = stripAccents(query.trim());
  if (q.length < 2) return [];
  const hits: ReaderSearchHit<T>[] = [];
  for (const part of parts) {
    const titleHit = stripAccents(
      `${part.title} ${part.chapterTitle || ''} ${part.moduleTitle || ''}`,
    ).includes(q);
    const body = plainText(part.content || '');
    const bodyNorm = stripAccents(body);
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
      const start = Math.max(0, firstIdx - 60);
      const end = Math.min(body.length, firstIdx + q.length + 80);
      snippet = `${start > 0 ? '…' : ''}${body.slice(start, end)}${end < body.length ? '…' : ''}`;
      const offset = (start > 0 ? 1 : 0) + (firstIdx - start);
      matchRange = [offset, offset + q.length];
    }
    hits.push({ part, snippet, matchRange, occurrences });
    if (hits.length >= limit) break;
  }
  return hits;
}
