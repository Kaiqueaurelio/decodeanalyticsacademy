export interface ExamPlan { daysLeft: number; remaining: number; perDay: number; overdue: boolean }
export function examPlan(examDateIso: string, total: number, done: number, today = new Date()): ExamPlan | null {
  const exam = new Date(`${examDateIso}T12:00:00`);
  if (Number.isNaN(exam.getTime())) return null;
  const start = new Date(today); start.setHours(12, 0, 0, 0);
  const daysLeft = Math.round((exam.getTime() - start.getTime()) / 86400000);
  const remaining = Math.max(0, total - done);
  const usable = Math.max(1, daysLeft);
  return { daysLeft, remaining, perDay: remaining === 0 ? 0 : Math.ceil(remaining / usable), overdue: daysLeft < 0 };
}
export interface Milestone { id: string; label: string; goal: number; value: number; unlocked: boolean }
export function milestones(stats: { answered: number; completed: number; started: number }): Milestone[] {
  const defs: Array<[string, string, number, number]> = [
    ['first-read', 'Primeira apostila aberta', 1, stats.started],
    ['first-done', 'Primeira apostila concluída', 1, stats.completed],
    ['five-done', '5 apostilas concluídas', 5, stats.completed],
    ['ten-done', '10 apostilas concluídas', 10, stats.completed],
    ['ex-50', '50 exercícios respondidos', 50, stats.answered],
    ['ex-200', '200 exercícios respondidos', 200, stats.answered],
    ['ex-500', '500 exercícios respondidos', 500, stats.answered],
  ];
  return defs.map(([id, label, goal, value]) => ({ id, label, goal, value, unlocked: value >= goal }));
}
export function speechChunks(text: string, max = 220): string[] {
  const clean = text.replace(/[#>*_`~|-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  const out: string[] = []; let cur = '';
  for (const s of sentences) {
    const t = s.trim(); if (!t) continue;
    if (cur && (cur.length + t.length + 1) > max) { out.push(cur); cur = t; } else cur = cur ? `${cur} ${t}` : t;
    while (cur.length > max) { out.push(cur.slice(0, max)); cur = cur.slice(max).trim(); }
  }
  if (cur) out.push(cur);
  return out;
}
