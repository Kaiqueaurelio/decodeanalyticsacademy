/**
 * Fonte única dos contadores do aluno (P1-C).
 *
 * Antes cada tela calculava do seu jeito: dashboard pela RPC
 * get_dashboard_stats, desempenho/perfil baixando `answers` (limite de
 * 1000 linhas do PostgREST e, no perfil, sem filtro de usuário — admin
 * via respostas de todo mundo). Resultado: 76/83/86% na mesma conta.
 * Agora o total vem sempre da RPC e as fórmulas moram aqui.
 */

export function accuracyPercent(hits: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((hits / total) * 100)));
}

/** Nível sempre derivado do XP (a coluna level do banco pode atrasar). */
export function levelFromXp(xpPoints: number): number {
  return Math.max(1, Math.floor(Math.max(0, xpPoints || 0) / 100) + 1);
}

export interface BadgeCriteriaInput {
  /** Total de respostas reais (RPC get_dashboard_stats). */
  totalAnswers: number;
  /** Acertos/erros por apostila (RPC get_dashboard_stats). */
  byApostila: Record<string, { hits: number; errors: number }>;
  currentStreak: number;
  longestStreak: number;
  flashcards: number;
  annotations: number;
  pomodoro: number;
  /** Apostilas publicadas concluídas / total publicado. */
  completions: number;
  publishedApostilas: number;
}

/**
 * Critérios espelhando award_badge no servidor — a conquista exibida é a
 * mesma que o servidor concederia. Nada de study_history (não é gravado
 * ao responder) nem perfect/all hardcoded em false.
 */
export function evaluateBadgeCriteria(input: BadgeCriteriaInput): Record<string, boolean> {
  const streak = Math.max(input.currentStreak || 0, input.longestStreak || 0);
  return {
    first_login: true,
    first_answer: input.totalAnswers >= 1,
    answers_100: input.totalAnswers >= 100,
    streak_7: streak >= 7,
    streak_30: streak >= 30,
    flashcards_50: input.flashcards >= 50,
    annotations_20: input.annotations >= 20,
    pomodoro_10: input.pomodoro >= 10,
    // Servidor: alguma apostila com respostas e 100% de acerto.
    perfect_apostila: Object.values(input.byApostila).some((s) => s.hits > 0 && s.errors === 0),
    all_apostilas: input.publishedApostilas > 0 && input.completions >= input.publishedApostilas,
  };
}

/** Cartão semeado de teste ("[Teste SRS] …") nunca aparece para o aluno. */
export function isTestFlashcard(front: string | null | undefined): boolean {
  return /^\s*\[teste\b/i.test(front || '');
}

/**
 * Progresso de leitura igual ao do leitor: partes vistas (em andamento
 * ou concluídas) sobre o total de partes. O card "Continue" e a lista
 * usam a mesma conta — antes o card só contava concluídas de lições
 * estruturadas (ou nada: 0%) enquanto o leitor subia com a rolagem.
 */
export function readingProgressPercent(viewed: number, total: number): number {
  if (!total || total <= 0) return 0;
  const pct = Math.round((Math.min(viewed, total) / total) * 100);
  return viewed > 0 ? Math.max(1, Math.min(100, pct)) : 0;
}

/**
 * Progresso honesto do card "Continue": a fração rolada manda.
 * Parte "vista" (in_progress) não é parte concluída — apostila de
 * 1 parte só aberta marcava 100% com 0 tópicos concluídos.
 * 100% só com fim real: fração >= 99,5% ou todas as partes concluídas.
 */
export function honestReadingPercent(input: {
  fraction?: number;
  completed?: number;
  viewed?: number;
  total?: number;
}): number {
  const fraction = Math.min(1, Math.max(0, Number(input.fraction || 0)));
  const completed = Math.max(0, input.completed || 0);
  const viewed = Math.max(0, input.viewed || 0);
  const total = Math.max(0, input.total || 0);
  const reachedEnd = fraction >= 0.995 || (total > 0 && completed >= total);
  const fractionPct = fraction > 0 ? Math.max(1, Math.round(fraction * 100)) : 0;
  const completedPct = total > 0 ? Math.round((Math.min(completed, total) / total) * 100) : 0;
  // Sem fração gravada, partes vistas só estimam em apostila multipartes
  // (1 parte vista de 1 é só "abriu", não progresso).
  const viewedPct = total > 1 && viewed > 0
    ? Math.max(1, Math.round((Math.min(viewed, total) / total) * 100))
    : 0;
  const pct = Math.max(fractionPct, completedPct, viewedPct);
  return reachedEnd ? 100 : Math.min(99, pct);
}
