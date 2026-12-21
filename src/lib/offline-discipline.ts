import { supabase } from '@/integrations/supabase/client';
import {
  getApostilaPageSavedDate,
  isMissingApostilaPageSavedDateColumn,
  sortApostilaPagesChronologically,
} from '@/lib/apostila-pages';
import {
  buildTreeFromPages,
  mergePagesIntoTree,
  shouldRestoreRootContent,
  type ApostilaPageProgress,
  type ApostilaPageRow,
  type ReaderTree,
} from '@/lib/apostila-reader-tree';
import { fixKnownAccents } from '@/lib/content-formatting';
import { saveApostilaOffline } from '@/lib/offline-apostila';

export interface OfflineDisciplineItem {
  id: string;
  title: string;
}

export interface OfflineDisciplineProgress {
  done: number;
  total: number;
  currentTitle: string;
  bytes: number;
}

export interface OfflineDisciplineResult {
  saved: number;
  failed: number;
  bytes: number;
}

function localPageProgress(userId: string, apostilaId: string): ApostilaPageProgress {
  try {
    return JSON.parse(localStorage.getItem(`apostila_page_progress_${userId}_${apostilaId}`) || '{}');
  } catch {
    return {};
  }
}

/**
 * Baixa a disciplina inteira para leitura offline, uma apostila por vez,
 * usando as mesmas consultas autorizadas e a mesma montagem de árvore do
 * leitor. Snapshot existente é atualizado, nunca apagado.
 */
export async function downloadDisciplineOffline(
  userId: string,
  items: OfflineDisciplineItem[],
  onProgress?: (progress: OfflineDisciplineProgress) => void,
): Promise<OfflineDisciplineResult> {
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  let saved = 0;
  let failed = 0;
  let bytes = 0;

  for (const [index, item] of unique.entries()) {
    onProgress?.({ done: index, total: unique.length, currentTitle: item.title, bytes });
    try {
      const [{ data: apostila, error: apostilaError }, { data: rpcData, error: rpcError }] =
        await Promise.all([
          supabase
            .from('apostilas')
            .select('title, published, status, content')
            .eq('id', item.id)
            .eq('published', true)
            .maybeSingle(),
          supabase.rpc('get_apostila_reader_tree', { _apostila_id: item.id }),
        ]);
      if (apostilaError || !apostila) throw apostilaError || new Error('Apostila indisponível');

      let pageResult: { data: any[] | null; error: any } = await (supabase.from('apostila_pages' as any) as any)
        .select('id, title, content, position, saved_date, updated_at, created_at')
        .eq('apostila_id', item.id)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (pageResult.error && isMissingApostilaPageSavedDateColumn(pageResult.error)) {
        pageResult = await (supabase.from('apostila_pages' as any) as any)
          .select('id, title, content, position, updated_at, created_at')
          .eq('apostila_id', item.id)
          .order('position', { ascending: true })
          .order('created_at', { ascending: true });
      }
      if (pageResult.error) throw pageResult.error;

      const savedPages = sortApostilaPagesChronologically(
        (pageResult.data || []).map((page: any, pageIndex: number) => ({
          ...page,
          position: page.position ?? pageIndex,
          saved_date: getApostilaPageSavedDate(page),
        })),
      ) as ApostilaPageRow[];
      const contentPages = [...savedPages];
      const mainContent = typeof apostila.content === 'string' ? apostila.content.trim() : '';
      if (shouldRestoreRootContent(mainContent, savedPages)) {
        contentPages.unshift({
          id: `main-${item.id}`,
          title: apostila.title || 'Conteúdo completo',
          content: mainContent,
          position: -1,
        });
      }

      const rpcTree = (!rpcError && rpcData as unknown as ReaderTree)
        || { apostila_id: item.id, modules: [] };
      const pageProgress = localPageProgress(userId, item.id);
      const tree = contentPages.length > 0
        ? mergePagesIntoTree(rpcTree, item.id, contentPages, pageProgress)
        : (rpcTree.modules?.length > 0
            ? rpcTree
            : buildTreeFromPages(item.id, contentPages, pageProgress));
      const payload = JSON.stringify(tree);
      const ok = await saveApostilaOffline(
        userId,
        item.id,
        fixKnownAccents(apostila.title || item.title || 'Apostila'),
        payload,
      );
      if (!ok) throw new Error('IndexedDB indisponível');
      saved += 1;
      bytes += new Blob([payload]).size;
    } catch {
      failed += 1;
    }
    onProgress?.({
      done: index + 1,
      total: unique.length,
      currentTitle: item.title,
      bytes,
    });
  }

  return { saved, failed, bytes };
}
