/** Lógica pura dos incrementos de estudo (dados reais, nada simulado). */

/** Revisão espaçada progressiva (SM-2 simplificado): intervalo cresce a cada acerto. */
export function srsNextIntervalDays(
  currentInterval: number | null | undefined,
  difficulty: 'easy' | 'medium' | 'hard',
): number {
  const current = Math.max(0, Math.floor(currentInterval || 0));
  if (difficulty === 'hard') return 1;
  if (difficulty === 'medium') return Math.max(3, Math.round(current * 1.6) || 3);
  return Math.max(7, Math.round(current * 2.4) || 7);
}

/** Início da semana (segunda-feira) em America/Sao_Paulo, como data ISO yyyy-mm-dd. */
export function weekStartIso(now = new Date()): string {
  const sp = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const day = (sp.getDay() + 6) % 7; // segunda = 0
  sp.setDate(sp.getDate() - day);
  const y = sp.getFullYear();
  const m = String(sp.getMonth() + 1).padStart(2, '0');
  const d = String(sp.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type WeeklyTotals = { exercises: number; chapters: number; minutes: number };

export const WEEKLY_GOALS: WeeklyTotals = { exercises: 20, chapters: 3, minutes: 60 };

export function weeklyProgress(totals: WeeklyTotals) {
  const parts = [
    { key: 'exercises' as const, label: 'exercícios', done: totals.exercises, goal: WEEKLY_GOALS.exercises },
    { key: 'chapters' as const, label: 'partes de apostila', done: totals.chapters, goal: WEEKLY_GOALS.chapters },
    { key: 'minutes' as const, label: 'minutos de estudo', done: totals.minutes, goal: WEEKLY_GOALS.minutes },
  ].map((p) => ({ ...p, percent: Math.min(100, Math.round((p.done / p.goal) * 100)) }));
  const overall = Math.round(parts.reduce((sum, p) => sum + p.percent, 0) / parts.length);
  return { parts, overall, complete: parts.every((p) => p.done >= p.goal) };
}

/** Certificado só quando todas as apostilas da disciplina estão concluídas de verdade. */
export function certificateEligible(statuses: Array<string | undefined>): boolean {
  return statuses.length > 0 && statuses.every((s) => s === 'concluida');
}

export function formatFocusTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
