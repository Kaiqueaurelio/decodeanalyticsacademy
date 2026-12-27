/**
 * Agregações puras da Home da Administração (referência "Admin Dashboard 2.0",
 * adaptada). Só transforma registros reais já buscados — nenhum número é
 * inventado aqui: sem registro, o resultado é zero/vazio honesto.
 */

export interface DayPoint {
  dia: string;
  cadastros: number;
  aberturas: number;
  conclusoes: number;
}

const DAY_MS = 86400000;

function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Série diária dos últimos `days` dias (hoje incluído), fuso local. */
export function buildDailySeries(
  cadastros: string[],
  aberturas: string[],
  conclusoes: string[],
  days = 30,
  now = new Date(),
): DayPoint[] {
  const points: DayPoint[] = [];
  const index = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * DAY_MS);
    const key = localDayKey(date);
    index.set(key, points.length);
    points.push({
      dia: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      cadastros: 0,
      aberturas: 0,
      conclusoes: 0,
    });
  }
  const add = (stamps: string[], field: 'cadastros' | 'aberturas' | 'conclusoes') => {
    for (const stamp of stamps) {
      const date = new Date(stamp);
      if (Number.isNaN(date.getTime())) continue;
      const i = index.get(localDayKey(date));
      if (i !== undefined) points[i][field]++;
    }
  };
  add(cadastros, 'cadastros');
  add(aberturas, 'aberturas');
  add(conclusoes, 'conclusoes');
  return points;
}

/**
 * Mapa de calor de atividade: 7 dias da semana (seg–dom) × 24 horas,
 * contando aberturas reais. Substitui o globo do vídeo — não temos dado
 * geográfico de aluno e localização nunca é inventada.
 */
export function buildHeatmap(stamps: string[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const stamp of stamps) {
    const date = new Date(stamp);
    if (Number.isNaN(date.getTime())) continue;
    const weekday = (date.getDay() + 6) % 7; // seg=0 … dom=6
    grid[weekday][date.getHours()]++;
  }
  return grid;
}

export interface RankedItem {
  id: string;
  title: string;
  count: number;
}

export function rankByApostila(
  rows: { apostila_id: string }[],
  titles: Map<string, string>,
  limit = 5,
): RankedItem[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.apostila_id, (counts.get(row.apostila_id) || 0) + 1);
  return [...counts.entries()]
    .map(([id, count]) => ({ id, title: titles.get(id) || 'Apostila removida', count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export interface CategorySlice {
  name: string;
  value: number;
}

/** Distribuição real de apostilas por categoria/disciplina. */
export function categoryDistribution(
  apostilas: { category: string | null }[],
  limit = 8,
): CategorySlice[] {
  const counts = new Map<string, number>();
  for (const a of apostilas) {
    const name = a.category?.trim() || 'Sem categoria';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const sorted = [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  if (sorted.length <= limit) return sorted;
  const head = sorted.slice(0, limit - 1);
  const rest = sorted.slice(limit - 1).reduce((sum, s) => sum + s.value, 0);
  return [...head, { name: 'Outras', value: rest }];
}

/** Distribuição real de apostilas por semestre. */
export function semesterDistribution(
  apostilas: { semester: number | null }[],
): CategorySlice[] {
  const counts = new Map<string, number>();
  for (const a of apostilas) {
    const name = a.semester ? `${a.semester}º semestre` : 'Sem semestre';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
}

export function distinctUsersSince(
  rows: { user_id: string | null; viewed_at: string }[],
  sinceMs: number,
): number {
  const users = new Set<string>();
  for (const row of rows) {
    if (row.user_id && new Date(row.viewed_at).getTime() >= sinceMs) users.add(row.user_id);
  }
  return users.size;
}
