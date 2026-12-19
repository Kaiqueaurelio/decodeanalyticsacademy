/**
 * Montagem do simulado no cliente, sem depender de Edge Function nem de
 * RPC nova: usa a listagem de exercícios já existente (id/pergunta/
 * alternativas, sem gabarito) e a correção continua no servidor pela
 * RPC check_exercise_answer. O gabarito nunca chega ao cliente antes
 * de responder.
 */
export type SimuladoExerciseRow = {
  id: string;
  question: string;
  options: unknown;
  apostila_id: string | null;
  type?: string | null;
  question_type?: string | null;
};

export type SimuladoPicked = {
  exerciseId: string;
  question: string;
  options: string[];
  apostilaId: string | null;
};

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickSimuladoQuestions(
  rows: SimuladoExerciseRow[],
  readApostilaIds: Set<string>,
  total = 20,
  random: () => number = Math.random,
): SimuladoPicked[] {
  const eligible = rows
    .map((row) => ({
      exerciseId: row.id,
      question: (row.question || '').trim(),
      options: Array.isArray(row.options) ? row.options.map(String).filter(Boolean) : [],
      apostilaId: row.apostila_id,
      essay: row.type === 'essay' || row.question_type === 'essay',
    }))
    .filter((row) => !row.essay && row.question && row.options.length >= 2);

  // Prioriza apostilas já lidas; no máximo 2 por apostila na primeira
  // passada para o simulado variar de disciplina.
  const read = shuffle(eligible.filter((r) => r.apostilaId && readApostilaIds.has(r.apostilaId)), random);
  const rest = shuffle(eligible.filter((r) => !(r.apostilaId && readApostilaIds.has(r.apostilaId))), random);

  const picked: SimuladoPicked[] = [];
  const perApostila = new Map<string, number>();
  const seenQuestions = new Set<string>();
  const tryPick = (row: (typeof eligible)[number], cap: number) => {
    if (picked.length >= total) return;
    const key = row.question.toLowerCase().replace(/\s+/g, ' ');
    if (seenQuestions.has(key)) return;
    const apKey = row.apostilaId || row.exerciseId;
    if ((perApostila.get(apKey) || 0) >= cap) return;
    seenQuestions.add(key);
    perApostila.set(apKey, (perApostila.get(apKey) || 0) + 1);
    picked.push({ exerciseId: row.exerciseId, question: row.question, options: row.options, apostilaId: row.apostilaId });
  };
  for (const row of [...read, ...rest]) tryPick(row, 2);
  for (const row of [...read, ...rest]) tryPick(row, Number.MAX_SAFE_INTEGER);
  return picked;
}
