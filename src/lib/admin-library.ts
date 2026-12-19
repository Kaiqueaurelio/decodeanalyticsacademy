/**
 * Utilidades da Biblioteca (admin): deduplicação de exibição.
 *
 * O acervo pode ter o mesmo livro registrado duas vezes (upload repetido).
 * A listagem administrativa mostra uma linha por livro, com selo de
 * duplicado e contagem — sem apagar registro nenhum do banco.
 */
export interface LibraryBookLike {
  id: string;
  title: string;
  author?: string | null;
  file_url?: string | null;
  cover_url?: string | null;
  published?: boolean | null;
  created_at?: string | null;
}

function normalize(value: string | null | undefined): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mesma obra = mesmo título+autor normalizados (re-upload gera outro
 * file_url, então arquivo não serve de chave). Sem título, cai para o arquivo.
 */
export function bookDedupeKey(book: LibraryBookLike): string {
  const title = normalize(book.title).replace(/\s*\(\d+\)\s*$/, '');
  if (title) return `obra:${title}|${normalize(book.author)}`;
  return `file:${normalize(book.file_url) || book.id}`;
}

export interface DedupedBook<T extends LibraryBookLike> {
  book: T;
  /** Quantos registros representam a mesma obra (1 = sem duplicado). */
  copies: number;
  duplicateIds: string[];
}

/**
 * Agrupa duplicados mantendo o registro "melhor": publicado primeiro,
 * depois o que tem capa, depois o mais recente.
 */
export function dedupeBooks<T extends LibraryBookLike>(books: T[]): DedupedBook<T>[] {
  const groups = new Map<string, T[]>();
  for (const book of books) {
    const key = bookDedupeKey(book);
    const group = groups.get(key) || [];
    group.push(book);
    groups.set(key, group);
  }
  const rank = (b: T) =>
    (b.published ? 2 : 0) + (b.cover_url ? 1 : 0);
  return [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) =>
      rank(b) - rank(a) ||
      String(b.created_at || '').localeCompare(String(a.created_at || '')),
    );
    return {
      book: sorted[0],
      copies: group.length,
      duplicateIds: sorted.slice(1).map((b) => b.id),
    };
  });
}
