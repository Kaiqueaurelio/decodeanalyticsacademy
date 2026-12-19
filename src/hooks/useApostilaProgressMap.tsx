/**
 * useApostilaProgressMap — calcula o progresso real de leitura de cada apostila
 * do aluno (lições concluídas / total de lições) para exibir a marcação
 * "Em andamento" ou "Concluída" nos cards do dashboard.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { untypedSupabase } from '@/lib/untyped-supabase';
import { useAuth } from '@/hooks/useAuth';
import { readingProgressPercent } from '@/lib/student-stats';

export type ApostilaProgress = {
  completed: number;
  total: number;
  percent: number;
  status: 'nao-iniciada' | 'em-andamento' | 'concluida';
};

export type ApostilaProgressMap = Record<string, ApostilaProgress>;

// Esta tabela está nas migrações do repositório, mas não nos tipos gerados
// desta instância. Mantém a consulta no mesmo cliente e tipa seu resultado.
type PageProgressRow = {
  apostila_id: string;
  page_key: string;
  status: string;
};

export function useApostilaProgressMap() {
  const { user } = useAuth();
  const [map, setMap] = useState<ApostilaProgressMap>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setMap({});
      setLoading(false);
      return;
    }

    let active = true;

    (async () => {
      setLoading(true);
      try {
        const [lessonsRes, progressRes, pagesRes, pageProgressRes] = await Promise.all([
          supabase
            .from('apostila_lessons')
            .select('id, apostila_chapters(apostila_modules(apostila_id))')
            .limit(5000),
          supabase
            .from('apostila_lesson_progress')
            .select('lesson_id, status')
            .eq('user_id', user.id)
            .limit(5000),
          supabase.from('apostila_pages')
            .select('id, apostila_id')
            .limit(5000),
          untypedSupabase.from('apostila_page_progress')
            .select('apostila_id, page_key, status')
            .eq('user_id', user.id)
            .limit(5000)
            .returns<PageProgressRow[]>(),
        ]);

        if (!active) return;

        const lessonToApostila = new Map<string, string>();
        const totals: Record<string, number> = {};

        for (const row of lessonsRes.data || []) {
          const apostilaId =
            row?.apostila_chapters?.apostila_modules?.apostila_id ?? null;
          if (!apostilaId) continue;
          lessonToApostila.set(row.id, apostilaId);
          totals[apostilaId] = (totals[apostilaId] || 0) + 1;
        }

        const completedPageKeys = new Set(
          (pageProgressRes.data || [])
            .filter((row) => row?.status === 'completed' || row?.status === 'concluida')
            .map((row) => `${row.apostila_id}:${row.page_key}`),
        );
        // Rolagem contínua grava in_progress: card reflete leitura parcial,
        // não 0% depois de rolar/responder.
        const inProgressByApostila: Record<string, number> = {};
        for (const row of pageProgressRes.data || []) {
          if (row?.status === 'in_progress' && row?.apostila_id) {
            inProgressByApostila[row.apostila_id] = (inProgressByApostila[row.apostila_id] || 0) + 1;
          }
        }
        const localPageProgress = new Map<string, Record<string, string>>();
        const completed: Record<string, number> = {};

        for (const row of pagesRes.data || []) {
          if (!row?.apostila_id || !row?.id) continue;
          totals[row.apostila_id] = (totals[row.apostila_id] || 0) + 1;
          if (!localPageProgress.has(row.apostila_id)) {
            try {
              localPageProgress.set(
                row.apostila_id,
                JSON.parse(localStorage.getItem(`apostila_page_progress_${user.id}_${row.apostila_id}`) || '{}'),
              );
            } catch {
              localPageProgress.set(row.apostila_id, {});
            }
          }
          const completedInDatabase = completedPageKeys.has(`${row.apostila_id}:${row.id}`);
          const completedOnDevice = localPageProgress.get(row.apostila_id)?.[row.id] === 'completed';
          if (completedInDatabase || completedOnDevice) {
            completed[row.apostila_id] = (completed[row.apostila_id] || 0) + 1;
          }
        }

        for (const row of progressRes.data || []) {
          if (row?.status === 'in_progress') {
            const apId = lessonToApostila.get(row.lesson_id);
            if (apId) inProgressByApostila[apId] = (inProgressByApostila[apId] || 0) + 1;
            continue;
          }
          if (row?.status !== 'completed' && row?.status !== 'concluida') continue;
          const apostilaId = lessonToApostila.get(row.lesson_id);
          if (!apostilaId) continue;
          completed[apostilaId] = (completed[apostilaId] || 0) + 1;
        }

        const next: ApostilaProgressMap = {};
        for (const [apostilaId, total] of Object.entries(totals)) {
          const done = completed[apostilaId] || 0;
          const partial = Math.min(total - done, inProgressByApostila[apostilaId] || 0);
          const percent = readingProgressPercent(done + partial, total);
          next[apostilaId] = {
            completed: done,
            total,
            percent,
            status: total > 0 && done >= total ? 'concluida' : done > 0 || partial > 0 ? 'em-andamento' : 'nao-iniciada',
          };
        }

        setMap(next);
      } catch {
        if (active) setMap({});
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  return { progressMap: map, loading };
}
