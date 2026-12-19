/**
 * useContinueWhereLeft — agrega os últimos pontos onde o aluno parou de estudar:
 *  • Apostilas (último chat com a IA na apostila → indica que estava lendo/perguntando)
 *  • Apostilas (última anotação criada)
 *  • Apostilas (última sessão de Pomodoro com apostila vinculada)
 *  • Livros / EPUBs (reading_progress)
 *
 * Retorna até 3 itens distintos por apostila/livro, ordenados por recência.
 * Usado no card "Continue de onde parou" no Dashboard.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { fixKnownAccents } from '@/lib/content-formatting';
import { honestReadingPercent } from '@/lib/student-stats';

export type ContinueItem =
  | {
      kind: 'apostila';
      id: string;            // apostila_id
      title: string;
      category?: string | null;
      lastAt: string;        // ISO
      reason: 'chat' | 'annotation' | 'pomodoro';
      progress?: number;
      lessonTitle?: string | null;
      completedLessons?: number;
      totalLessons?: number;
      href: string;
    }
  | {
      kind: 'book';
      id: string;            // book_id
      title: string;
      category?: string | null;
      lastAt: string;
      reason: 'reading';
      progress?: number;
      page?: number | null;
      href: string;
    };

export function useContinueWhereLeft(limit = 3) {
  const { user } = useAuth();
  const [items, setItems] = useState<ContinueItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    let active = true;

    (async () => {
      setLoading(true);
      try {
        const [lessonProgress, chats, annots, pomos, pageProgress, allLessons, allPages, reads] = await Promise.all([
          supabase
            .from('apostila_lesson_progress')
            .select('lesson_id, status, updated_at, apostila_lessons(title, apostila_chapters(title, apostila_modules(apostila_id, apostilas(title, category))))')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(500),
          supabase
            .from('apostila_chats')
            .select('apostila_id, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(10),
          supabase
            .from('annotations')
            .select('apostila_id, updated_at')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(10),
          supabase
            .from('pomodoro_sessions')
            .select('apostila_id, created_at')
            .eq('user_id', user.id)
            .not('apostila_id', 'is', null)
            .order('created_at', { ascending: false })
            .limit(10),
          (async () => {
            const withFraction = await (supabase.from('apostila_page_progress' as never) as any)
              .select('apostila_id, page_key, status, updated_at, scroll_fraction')
              .eq('user_id', user.id)
              .order('updated_at', { ascending: false })
              .limit(500);
            if (!withFraction.error) return withFraction;
            // Coluna scroll_fraction pode não existir ainda (migration
            // pendente): sem o fallback a consulta inteira falhava e o
            // card nunca trocava para a última apostila lida.
            return (supabase.from('apostila_page_progress' as never) as any)
              .select('apostila_id, page_key, status, updated_at')
              .eq('user_id', user.id)
              .order('updated_at', { ascending: false })
              .limit(500);
          })(),
          supabase
            .from('apostila_lessons')
            .select('id, apostila_chapters(apostila_modules(apostila_id))')
            .limit(5000),
          supabase
            .from('apostila_pages')
            .select('id, apostila_id')
            .limit(5000),
          supabase
            .from('reading_progress')
            .select('book_id, updated_at, current_page, progress_percentage')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(10),
        ]);

        const failedRequest = [lessonProgress, chats, annots, pomos, reads].find((response) => response.error); // page_progress é complementar
        if (failedRequest?.error) throw failedRequest.error;

        // Aggregate latest per apostila across all study sources.
        const apostilaMap = new Map<string, { lastAt: string; reason: ContinueItem['reason'] extends infer R ? R : never }>();
        const push = (id: string | null | undefined, when: string, reason: 'chat' | 'annotation' | 'pomodoro') => {
          if (!id || !when) return;
          const prev = apostilaMap.get(id);
          if (!prev || new Date(when) > new Date(prev.lastAt as string)) {
            apostilaMap.set(id, { lastAt: when, reason });
          }
        };
        const pageLessonByApostila = new Map<string, string>();
        for (const row of (pageProgress?.data || []) as any[]) {
          if (!pageLessonByApostila.has(row.apostila_id)) pageLessonByApostila.set(row.apostila_id, `page:${row.page_key}`);
          push(row.apostila_id, row.updated_at, 'annotation');
        }
        // Progresso igual ao do leitor: partes vistas (in_progress ou
        // completed, lições + páginas) sobre o total de partes. Antes o
        // card só tinha progresso de lição estruturada concluída e o
        // resto caía em 0% mesmo com a leitura andando.
        const totalParts = new Map<string, number>();
        for (const row of (allLessons.data || []) as any[]) {
          const apId = row?.apostila_chapters?.apostila_modules?.apostila_id;
          if (apId) totalParts.set(apId, (totalParts.get(apId) || 0) + 1);
        }
        for (const row of (allPages.data || []) as any[]) {
          if (row?.apostila_id) totalParts.set(row.apostila_id, (totalParts.get(row.apostila_id) || 0) + 1);
        }
        const viewedParts = new Map<string, Set<string>>();
        const completedParts = new Map<string, Set<string>>();
        const markPart = (apId: string | null | undefined, key: string, status: string) => {
          if (!apId) return;
          if (!viewedParts.has(apId)) viewedParts.set(apId, new Set());
          viewedParts.get(apId)!.add(key);
          if (status === 'completed' || status === 'concluida') {
            if (!completedParts.has(apId)) completedParts.set(apId, new Set());
            completedParts.get(apId)!.add(key);
          }
        };
        for (const row of (pageProgress?.data || []) as any[]) {
          markPart(row.apostila_id, `page:${row.page_key}`, row.status);
        }
        const scrollFractionByApostila = new Map<string, number>();
        for (const row of (pageProgress?.data || []) as any[]) {
          const f = Number(row.scroll_fraction || 0);
          if (f > (scrollFractionByApostila.get(row.apostila_id) || 0)) {
            scrollFractionByApostila.set(row.apostila_id, f);
          }
        }
        const progressFor = (apId: string) => {
          const total = totalParts.get(apId) || 0;
          const viewed = Math.min(total || Number.MAX_SAFE_INTEGER, viewedParts.get(apId)?.size || 0);
          // Fração rolada gravada é o piso: 1 parte com muitas seções
          // rolada até a metade não é 0% só porque é 1 parte vista.
          let fraction = scrollFractionByApostila.get(apId) || 0;
          if (!fraction && user?.id) {
            try {
              fraction = Number(localStorage.getItem(`apostila_scroll_fraction_${user.id}_${apId}`) || 0);
            } catch { fraction = 0; }
          }
          return {
            // Fração rolada manda; 100% só com fim real (nunca 1 parte
            // vista de 1 com 0 tópicos concluídos).
            progress: honestReadingPercent({
              fraction,
              completed: completedParts.get(apId)?.size || 0,
              viewed,
              total,
            }),
            completedLessons: completedParts.get(apId)?.size || 0,
            totalLessons: total || undefined,
          };
        };

        chats.data?.forEach((r) => push(r.apostila_id, r.created_at, 'chat'));
        annots.data?.forEach((r) => push(r.apostila_id, r.updated_at, 'annotation'));
        pomos.data?.forEach((r) => push(r.apostila_id, r.created_at, 'pomodoro'));

        const structuredProgress = new Map<string, {
          title: string;
          category: string | null;
          lessonId: string;
          lessonTitle: string;
          lastAt: string;
          completed: number;
          total: number;
        }>();

        for (const row of lessonProgress.data || []) {
          const lesson = row.apostila_lessons;
          const chapter = lesson?.apostila_chapters;
          const module = chapter?.apostila_modules;
          const apostila = module?.apostilas;
          const apostilaId = module?.apostila_id;
          if (!apostilaId || !apostila) continue;

          markPart(apostilaId, `lesson:${row.lesson_id}`, row.status);
          const existing = structuredProgress.get(apostilaId);
          structuredProgress.set(apostilaId, {
            title: fixKnownAccents(apostila.title || ''),
            category: apostila.category ? fixKnownAccents(apostila.category) : null,
            lessonId: existing?.lessonId || row.lesson_id,
            lessonTitle: existing?.lessonTitle || lesson.title,
            lastAt: existing?.lastAt || row.updated_at,
            completed: (existing?.completed || 0) + (row.status === 'completed' ? 1 : 0),
            total: (existing?.total || 0) + 1,
          });
        }

        const apostilaIds = Array.from(apostilaMap.keys()).slice(0, 6);
        const bookIds = (reads.data || []).map((r) => r.book_id).slice(0, 6);

        const [apResp, bkResp] = await Promise.all([
          apostilaIds.length
            ? supabase.from('apostilas').select('id, title, category').in('id', apostilaIds)
            : Promise.resolve({ data: [] as { id: string; title: string; category: string | null }[] }),
          bookIds.length
            ? supabase.from('books').select('id, title, author').in('id', bookIds)
            : Promise.resolve({ data: [] as { id: string; title: string; author: string | null }[] }),
        ]);
        const apMap = new Map((apResp.data || []).map((a) => [a.id, a]));
        const bkMap = new Map((bkResp.data || []).map((b) => [b.id, b]));

        const merged: ContinueItem[] = [];

        for (const [apostilaId, info] of structuredProgress.entries()) {
          merged.push({
            kind: 'apostila',
            id: apostilaId,
            title: info.title,
            category: info.category,
            lastAt: info.lastAt,
            reason: 'annotation',
            ...progressFor(apostilaId),
            lessonTitle: info.lessonTitle ? fixKnownAccents(info.lessonTitle) : info.lessonTitle,
            href: `/reader/${apostilaId}?lesson=${encodeURIComponent(info.lessonId)}`,
          });
        }

        for (const [aid, info] of apostilaMap.entries()) {
          if (structuredProgress.has(aid)) continue;
          const ap = apMap.get(aid);
          if (!ap) continue;
          merged.push({
            kind: 'apostila',
            id: aid,
            title: fixKnownAccents(ap.title || ''),
            category: ap.category ? fixKnownAccents(ap.category) : ap.category,
            lastAt: info.lastAt as string,
            reason: info.reason as 'chat' | 'annotation' | 'pomodoro',
            ...progressFor(aid),
            href: pageLessonByApostila.has(aid) ? `/reader/${aid}?lesson=${encodeURIComponent(pageLessonByApostila.get(aid)!)}` : `/reader/${aid}`,
          });
        }
        for (const r of reads.data || []) {
          const bk = bkMap.get(r.book_id);
          if (!bk) continue;
          merged.push({
            kind: 'book',
            id: r.book_id,
            title: bk.title,
            category: bk.author || null,
            lastAt: r.updated_at,
            reason: 'reading',
            progress: Number(r.progress_percentage || 0),
            page: r.current_page,
            href: `/livros?open=${r.book_id}`,
          });
        }

        // Última leitura gravada pelo leitor neste aparelho: entra na
        // ordenação por recência mesmo se o progresso no banco atrasar.
        try {
          const lastRead = JSON.parse(localStorage.getItem(`apostila_last_read_${user.id}`) || 'null');
          if (lastRead?.id && lastRead?.at) {
            const existing = merged.find((item) => item.kind === 'apostila' && item.id === lastRead.id);
            const fractionPct = honestReadingPercent({ fraction: Number(lastRead.fraction || 0) });
            if (existing && existing.kind === 'apostila') {
              if (new Date(lastRead.at) > new Date(existing.lastAt)) existing.lastAt = lastRead.at;
              existing.progress = Math.max(existing.progress || 0, fractionPct);
            } else if (lastRead.title) {
              merged.push({
                kind: 'apostila', id: lastRead.id, title: fixKnownAccents(lastRead.title),
                category: null, lastAt: lastRead.at, reason: 'annotation',
                progress: fractionPct, href: `/reader/${lastRead.id}`,
              });
            }
          }
        } catch { /* sem storage */ }

        merged.sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());

        if (active) setItems(merged.slice(0, limit));
      } catch (e) {
        console.warn('[useContinueWhereLeft] error', e);
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user, limit]);

  return { items, loading };
}
