/**
 * Ritmo de estudo — ideias de concorrentes refeitas do nosso jeito,
 * só com dados reais do aluno (nada inventado, nada simulado).
 *
 * 1. Folga da sequência (inspirado no "streak freeze" do Duolingo,
 *    mas aqui a folga é conquistada estudando, não comprada):
 *    a cada 7 dias de sequência o aluno ganha 1 folga (máx. 2 guardadas);
 *    um dia sem estudar consome a folga em vez de zerar a sequência.
 * 2. Domínio por disciplina (inspirado no Mastery da Khan Academy,
 *    mas com próximo passo clicável): nível pela leitura real das
 *    apostilas da disciplina.
 * 3. Meta diária ajustável (Duolingo) em minutos reais de hoje.
 * 4. Previsão de revisões (Anki): quantos flashcards vencem em cada
 *    um dos próximos 7 dias, pela data real de próxima revisão.
 */

const DAY_MS = 86_400_000;

function toDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Sequência atual contando folgas conquistadas. `studyDays`: datas ISO yyyy-mm-dd com estudo real. */
export function streakWithFreezes(studyDays: string[], today = new Date()) {
  const days = new Set(studyDays.map((d) => d.slice(0, 10)));
  let streak = 0;
  let freezesEarned = 0;
  let freezesUsed = 0;
  // Começa de hoje; se hoje ainda não estudou, a sequência vale até ontem.
  let cursor = new Date(`${toDayKey(today)}T12:00:00Z`);
  if (!days.has(toDayKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
  while (true) {
    const key = toDayKey(cursor);
    if (days.has(key)) {
      streak += 1;
      if (streak % 7 === 0) freezesEarned = Math.min(2, freezesEarned + 1);
    } else if (freezesEarned > freezesUsed && streak > 0) {
      freezesUsed += 1;
      streak += 1; // dia de folga mantém a sequência, sem fingir estudo
    } else {
      break;
    }
    cursor = new Date(cursor.getTime() - DAY_MS);
    if (streak > 3650) break;
  }
  return { streak, freezesAvailable: freezesEarned - freezesUsed, freezesUsed };
}

export type MasteryLevel = 'nao-iniciado' | 'tentando' | 'familiar' | 'proficiente' | 'dominado';

export const MASTERY_LABEL: Record<MasteryLevel, string> = {
  'nao-iniciado': 'Não iniciado',
  tentando: 'Tentando',
  familiar: 'Familiar',
  proficiente: 'Proficiente',
  dominado: 'Dominado',
};

/** Nível de domínio pela fração real de apostilas concluídas/em andamento. */
export function masteryLevel(total: number, concluded: number, inProgress: number): MasteryLevel {
  if (total <= 0 || (concluded === 0 && inProgress === 0)) return 'nao-iniciado';
  const ratio = concluded / total;
  if (ratio >= 1) return 'dominado';
  if (ratio >= 0.7) return 'proficiente';
  if (ratio >= 0.35) return 'familiar';
  return 'tentando';
}

export function masteryByDiscipline(
  apostilas: Array<{ id: string; category?: string | null }>,
  readingProgress: Record<string, { status: string } | undefined>,
) {
  const byCategory = new Map<string, { total: number; concluded: number; inProgress: number }>();
  for (const a of apostilas) {
    const category = a.category?.trim() || 'Geral';
    const entry = byCategory.get(category) || { total: 0, concluded: 0, inProgress: 0 };
    entry.total += 1;
    const status = readingProgress[a.id]?.status;
    if (status === 'concluida') entry.concluded += 1;
    else if (status) entry.inProgress += 1;
    byCategory.set(category, entry);
  }
  return [...byCategory.entries()]
    .map(([category, e]) => ({
      category,
      ...e,
      percent: e.total ? Math.round((e.concluded / e.total) * 100) : 0,
      level: masteryLevel(e.total, e.concluded, e.inProgress),
    }))
    .filter((d) => d.level !== 'nao-iniciado')
    .sort((a, b) => b.percent - a.percent);
}

export const DAILY_GOAL_OPTIONS = [10, 20, 30, 45] as const;

export function dailyGoalProgress(minutesToday: number, goalMinutes: number) {
  const goal = Math.max(1, goalMinutes);
  return {
    percent: Math.min(100, Math.round((minutesToday / goal) * 100)),
    complete: minutesToday >= goal,
    remaining: Math.max(0, goal - minutesToday),
  };
}

/** Previsão Anki: cartões vencendo hoje e nos próximos 6 dias (datas reais). */
export function reviewForecast(nextReviews: Array<string | null>, today = new Date()) {
  const start = new Date(`${toDayKey(today)}T00:00:00Z`).getTime();
  const buckets = Array.from({ length: 7 }, (_, i) => ({
    offset: i,
    label: i === 0 ? 'hoje' : i === 1 ? 'amanhã' : `em ${i} dias`,
    count: 0,
  }));
  for (const raw of nextReviews) {
    if (!raw) { buckets[0].count += 1; continue; }
    const t = new Date(raw).getTime();
    if (Number.isNaN(t)) continue;
    const offset = Math.floor((t - start) / DAY_MS);
    if (offset <= 0) buckets[0].count += 1;
    else if (offset < 7) buckets[offset].count += 1;
  }
  return buckets;
}
