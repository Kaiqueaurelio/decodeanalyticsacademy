import {
  getPageDisplayTitle,
  isPlaceholderPageContent,
  isSubstantialDuplicateContent,
  isTestPageTitle,
  normalizeContentForComparison,
} from '@/lib/content-formatting';
import { getApostilaPageSavedDate } from '@/lib/apostila-pages';

/**
 * Montagem da árvore do leitor, compartilhada entre a tela de leitura e o
 * download offline da disciplina. Mesma regra nos dois lugares: o snapshot
 * baixado é exatamente a árvore que o leitor abriria online.
 */

export interface ReaderLesson {
  id: string;
  title: string;
  order_index: number;
  estimated_minutes: number | null;
  difficulty: string | null;
  content_status: string;
  progress_status: "in_progress" | "completed" | null;
  bookmarked: boolean;
  // Conteúdo local usado quando a página vem de apostila_pages, sem lição estruturada.
  content_md?: string;
  saved_date?: string | null;
}
export interface ReaderChapter {
  id: string;
  title: string;
  summary: string | null;
  order_index: number;
  estimated_minutes: number | null;
  lessons: ReaderLesson[];
}
export interface ReaderModule {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  estimated_minutes: number | null;
  chapters: ReaderChapter[];
}
export interface ReaderTree {
  apostila_id: string;
  modules: ReaderModule[];
}

export type ApostilaPageRow = {
  id: string;
  title: string;
  content: string;
  position: number;
  updated_at?: string | null;
  created_at?: string | null;
  saved_date?: string | null;
};

export type ApostilaPageProgress = Record<string, "in_progress" | "completed">;

export function buildPagesModule(apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): ReaderModule | null {
  if (pages.length === 0) return null;

  return {
    id: `pages-module-${apostilaId}`,
    title: 'Páginas da apostila',
    description: 'Conteúdo criado no editor de páginas',
    order_index: Number.MAX_SAFE_INTEGER,
    estimated_minutes: null,
    chapters: [{
      id: `pages-chapter-${apostilaId}`,
      title: 'Conteúdo adicional',
      summary: null,
      order_index: Number.MAX_SAFE_INTEGER,
      estimated_minutes: null,
      lessons: pages.map((page, index) => ({
        id: `page:${page.id}`,
        title: getPageDisplayTitle(page.title, `Página ${index + 1}`),
        order_index: page.position ?? index,
        estimated_minutes: null,
        difficulty: null,
        content_status: 'ready',
        progress_status: pageProgress[page.id] || null,
        bookmarked: false,
        content_md: page.content || '',
        saved_date: getApostilaPageSavedDate(page),
      })),
    }],
  };
}

export function buildTreeFromPages(apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): ReaderTree {
  const pagesModule = buildPagesModule(apostilaId, pages, pageProgress);
  return {
    apostila_id: apostilaId,
    modules: pagesModule ? [pagesModule] : [],
  };
}

export function shouldRestoreRootContent(
  mainContent: string,
  savedPages: ApostilaPageRow[],
  treeLessonContents: string[] = [],
): boolean {
  const normalizedMain = normalizeContentForComparison(mainContent);
  if (!normalizedMain || isPlaceholderPageContent(mainContent)) return false;

  const existingContents = [
    ...savedPages.map((page) => page.content || ''),
    ...treeLessonContents,
  ];

  const rootIsAlreadyRepresented = existingContents.some((content) => {
    const normalized = normalizeContentForComparison(content);
    return normalized === normalizedMain || normalized.includes(normalizedMain);
  });

  // Páginas parciais nunca devem esconder o material integral. O limiar antigo
  // de 25% fazia uma apostila recém-importada parecer incompleta quando algumas
  // páginas já haviam sido criadas no editor. Só omitimos a raiz se ela já está
  // integralmente presente em uma página ou lição estruturada.
  return !rootIsAlreadyRepresented;
}

export function mergePagesIntoTree(tree: ReaderTree, apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): ReaderTree {
  const usablePages = pages.filter((page) => !isPlaceholderPageContent(page.content || '') && !isTestPageTitle(page.title || ''));
  const prunedTree: ReaderTree = {
    ...tree,
    modules: tree.modules
      .map((module) => ({
        ...module,
        chapters: module.chapters
          .map((chapter) => ({
            ...chapter,
            lessons: chapter.lessons.filter((lesson) => {
              const lessonContent = lesson.content_md || '';
              const lessonLength = normalizeContentForComparison(lessonContent).length;
              return !usablePages.some((page) => {
                const pageLength = normalizeContentForComparison(page.content || '').length;
                return pageLength > lessonLength
                  && isSubstantialDuplicateContent(lessonContent, page.content || '');
              });
            }),
          }))
          .filter((chapter) => chapter.lessons.length > 0),
      }))
      .filter((module) => module.chapters.length > 0),
  };

  const existingKeys = prunedTree.modules
    .flatMap((module) => module.chapters.flatMap((chapter) => chapter.lessons))
    .map((lesson) => normalizeContentForComparison(lesson.content_md || ''))
    .filter(Boolean);

  // Quando duas páginas guardam versões diferentes da mesma aula (ex.: uma
  // reedição ampliada salva depois), sempre prevalece a versão mais completa.
  const distinctPages = usablePages.reduce<ApostilaPageRow[]>((acc, page) => {
    const key = normalizeContentForComparison(page.content || '');
    if (!key) return acc;
    if (existingKeys.some((existing) => existing === key || isSubstantialDuplicateContent(existing, key))) {
      return acc;
    }

    const duplicateIndex = acc.findIndex((saved) =>
      isSubstantialDuplicateContent(saved.content || '', page.content || ''),
    );
    if (duplicateIndex === -1) {
      acc.push(page);
      return acc;
    }

    const savedLength = normalizeContentForComparison(acc[duplicateIndex].content || '').length;
    if (key.length > savedLength) acc[duplicateIndex] = page;
    return acc;
  }, []);
  const pagesModule = buildPagesModule(apostilaId, distinctPages, pageProgress);
  if (!pagesModule) return prunedTree;

  // O RPC pode retornar módulos estruturados e também existir conteúdo criado
  // pelo editor em apostila_pages. Só anexamos páginas que ainda não estão na árvore.
  const alreadyIncluded = prunedTree.modules.some((module) => module.id === pagesModule.id);
  if (alreadyIncluded) return prunedTree;

  return {
    ...prunedTree,
    modules: [...prunedTree.modules, pagesModule],
  };
}
