export interface ApostilaPendenciaInput {
  id: string;
  title: string;
  category: string | null;
  published: boolean | null;
  content: string | null;
}

export interface ApostilaPendencia {
  id: string;
  title: string;
  category: string | null;
  published: boolean;
  chars: number;
  hasGlossary: boolean;
  exercises: number;
  materials: number;
  missing: string[];
}

/** Mesmos critérios da Revisão Final de publicação. */
export function auditApostilaPendencias(
  apostilas: ApostilaPendenciaInput[],
  exerciseCounts: Record<string, number>,
  materialCounts: Record<string, number>,
): ApostilaPendencia[] {
  return apostilas.map((a) => {
    const content = (a.content || '').toLowerCase();
    const hasGlossary = content.includes('glossário') || content.includes('termos');
    const exercises = exerciseCounts[a.id] || 0;
    const materials = materialCounts[a.id] || 0;
    const missing: string[] = [];
    if (!hasGlossary) missing.push('Glossário');
    if (exercises < 5) missing.push(`Exercícios (${exercises}/5)`);
    if (materials < 1) missing.push('Materiais');
    if ((a.content || '').replace(/<[^>]+>/g, '').trim().length < 50) missing.push('Conteúdo');
    return {
      id: a.id,
      title: a.title,
      category: a.category,
      published: Boolean(a.published),
      chars: (a.content || '').length,
      hasGlossary,
      exercises,
      materials,
      missing,
    };
  });
}

export function countByApostila(rows: { apostila_id: string | null }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.apostila_id) counts[row.apostila_id] = (counts[row.apostila_id] || 0) + 1;
  }
  return counts;
}
