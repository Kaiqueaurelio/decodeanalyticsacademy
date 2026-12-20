/**
 * Gamificação com diferencial — lógica pura, só dado real do aluno.
 *
 * 1. Ella companheira: frase por regra local (sem chamar IA, sem custo),
 *    montada apenas com números que vieram do banco. Se um dado não
 *    existe, a frase simplesmente não fala dele — nunca inventa.
 * 2. Liga da semana: divisões por faixa de XP semanal (não por posição,
 *    turma pequena) e limites da semana segunda–domingo em
 *    America/Sao_Paulo.
 * 3. Mapa de jornada: estado real de cada apostila da disciplina
 *    (concluída / atual / próxima), sem trava — tudo clicável.
 * 4. Compartilhar conquista: texto pronto a partir de conquista real;
 *    só é publicado se o aluno clicar e confirmar.
 */
import { weekStartIso } from './study-increments';

/* ------------------------------------------------------------------ */
/* 1. Ella companheira                                                 */
/* ------------------------------------------------------------------ */

export interface CompanionInput {
  /** Título da última apostila onde o aluno parou, se houver. */
  lastApostilaTitle?: string | null;
  /** Rota para retomar essa apostila. */
  lastApostilaHref?: string | null;
  /** Dias seguidos de estudo (sequência real). */
  streakDays?: number;
  /** Folgas da sequência guardadas (conquistadas estudando). */
  freezesAvailable?: number;
  /** Quanto falta no desafio da semana; null = sem dado. */
  weeklyRemaining?: { exercises: number; chapters: number; minutes: number } | null;
  /** Desafio da semana já cumprido. */
  weeklyComplete?: boolean;
  /** Exercícios já respondidos no total. */
  totalAnswered?: number;
  /** Progresso geral 0–100. */
  overallProgress?: number;
}

export interface CompanionMessage {
  message: string;
  actionLabel: string;
  actionHref: string;
}

const plural = (n: number, singular: string, pluralForm: string) =>
  n === 1 ? singular : pluralForm;

/**
 * Escolhe a frase da Ella por prioridade de utilidade:
 * marco perto no desafio da semana → retomar onde parou → sequência →
 * folga guardada → começo → progresso geral.
 */
export function companionMessage(input: CompanionInput): CompanionMessage {
  const remaining = input.weeklyRemaining;
  if (input.weeklyComplete) {
    return {
      message: 'Desafio da semana cumprido. Eu vi daqui — bom trabalho.',
      actionLabel: 'Ver minhas disciplinas',
      actionHref: '/dashboard#minhas-disciplinas',
    };
  }
  if (remaining && remaining.exercises > 0 && remaining.exercises <= 5) {
    return {
      message: `Faltam ${remaining.exercises} ${plural(remaining.exercises, 'exercício', 'exercícios')} pra fechar o desafio da semana. Quer fechar comigo?`,
      actionLabel: `Fazer ${remaining.exercises === 1 ? 'o exercício' : `os ${remaining.exercises} exercícios`}`,
      actionHref: '/exercicios',
    };
  }
  if (remaining && remaining.chapters > 0 && remaining.chapters <= 2 && remaining.exercises === 0) {
    return {
      message: `Falta${remaining.chapters === 1 ? '' : 'm'} ${remaining.chapters} ${plural(remaining.chapters, 'parte de apostila', 'partes de apostila')} pra fechar o desafio da semana.`,
      actionLabel: 'Abrir uma apostila',
      actionHref: '/dashboard#minhas-disciplinas',
    };
  }
  if (input.lastApostilaTitle && input.lastApostilaHref) {
    const streakNote =
      input.streakDays && input.streakDays >= 2
        ? ` E você está há ${input.streakDays} dias seguidos estudando.`
        : '';
    return {
      message: `Você parou em “${input.lastApostilaTitle}”.${streakNote} Continua de onde parou?`,
      actionLabel: 'Continuar de onde parou',
      actionHref: input.lastApostilaHref,
    };
  }
  if (input.streakDays && input.streakDays >= 2) {
    const freezeNote =
      input.freezesAvailable && input.freezesAvailable > 0
        ? ` Você ainda tem ${input.freezesAvailable} ${plural(input.freezesAvailable, 'folga guardada', 'folgas guardadas')} pra um dia difícil.`
        : '';
    return {
      message: `${input.streakDays} dias seguidos estudando.${freezeNote} Bora manter o ritmo hoje?`,
      actionLabel: 'Fazer exercícios',
      actionHref: '/exercicios',
    };
  }
  if (input.freezesAvailable && input.freezesAvailable > 0) {
    return {
      message: `Você tem ${input.freezesAvailable} ${plural(input.freezesAvailable, 'folga da sequência guardada', 'folgas da sequência guardadas')}. Um dia difícil não zera seu ritmo.`,
      actionLabel: 'Abrir uma apostila',
      actionHref: '/dashboard#minhas-disciplinas',
    };
  }
  if (!input.totalAnswered) {
    return {
      message: 'Sou a Ella, sua companheira de estudo. Começa com um exercício rápido ou uma apostila — eu acompanho daqui.',
      actionLabel: 'Começar agora',
      actionHref: '/exercicios',
    };
  }
  if (input.overallProgress !== undefined && input.overallProgress > 80) {
    return {
      message: 'Você já passou da maior parte. Falta pouco pra fechar — segue comigo.',
      actionLabel: 'Ver minhas disciplinas',
      actionHref: '/dashboard#minhas-disciplinas',
    };
  }
  return {
    message: 'Bom te ver de volta. Continua de onde parou, no seu ritmo.',
    actionLabel: 'Ver minhas disciplinas',
    actionHref: '/dashboard#minhas-disciplinas',
  };
}

/* Comemoração de marco real, uma vez por marco. */

export interface MilestoneCelebration {
  key: string;
  title: string;
  message: string;
}

export function milestoneCelebrations(input: {
  level?: number;
  streakDays?: number;
  completedDisciplines?: string[];
}): MilestoneCelebration[] {
  const out: MilestoneCelebration[] = [];
  for (const discipline of input.completedDisciplines || []) {
    out.push({
      key: `disciplina:${discipline}`,
      title: 'Disciplina concluída',
      message: `Você concluiu todas as apostilas de ${discipline}. Certificado liberado no seu painel.`,
    });
  }
  if (input.level && input.level > 1) {
    out.push({
      key: `nivel:${input.level}`,
      title: `Nível ${input.level}`,
      message: `Você chegou ao nível ${input.level}. XP ganho estudando de verdade.`,
    });
  }
  if (input.streakDays && input.streakDays >= 7) {
    const threshold = Math.floor(input.streakDays / 7) * 7;
    out.push({
      key: `sequencia:${threshold}`,
      title: `${threshold} dias seguidos`,
      message: `${threshold} dias seguidos de estudo. Constância é o que separa quem chega lá.`,
    });
  }
  return out;
}

/**
 * Marco pendente de comemoração: o primeiro ainda não visto.
 * Retorna também todas as chaves atuais para marcar como vistas ao
 * dispensar — assim nunca empilha comemoração antiga (sem spam).
 */
export function pendingCelebration(
  celebrations: MilestoneCelebration[],
  seenKeys: string[],
): { celebration: MilestoneCelebration | null; allKeys: string[] } {
  const seen = new Set(seenKeys);
  const celebration = celebrations.find((c) => !seen.has(c.key)) || null;
  return { celebration, allKeys: celebrations.map((c) => c.key) };
}

/* ------------------------------------------------------------------ */
/* 2. Liga da semana                                                   */
/* ------------------------------------------------------------------ */

export interface LeagueDivision {
  name: string;
  minXp: number;
}

/** Divisões por faixa de XP da semana — sobe pelo próprio esforço. */
export const LEAGUE_DIVISIONS: LeagueDivision[] = [
  { name: 'Bronze', minXp: 1 },
  { name: 'Prata', minXp: 100 },
  { name: 'Ouro', minXp: 250 },
  { name: 'Platina', minXp: 500 },
  { name: 'Diamante', minXp: 1000 },
];

export function leagueDivision(weeklyXp: number): {
  current: LeagueDivision | null;
  next: LeagueDivision | null;
  xpToNext: number;
} {
  const xp = Math.max(0, Math.floor(weeklyXp || 0));
  let current: LeagueDivision | null = null;
  let next: LeagueDivision | null = null;
  for (const division of LEAGUE_DIVISIONS) {
    if (xp >= division.minXp) current = division;
    else if (!next) next = division;
  }
  return { current, next, xpToNext: next ? next.minXp - xp : 0 };
}

/** Segunda e domingo da semana atual em America/Sao_Paulo (yyyy-mm-dd). */
export function weekBoundsIso(now = new Date()): { start: string; end: string } {
  const start = weekStartIso(now);
  const endDate = new Date(`${start}T12:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 6);
  return { start, end: endDate.toISOString().slice(0, 10) };
}

/** Posição (1 = primeiro) do aluno na lista ordenada da liga; null se fora. */
export function leaguePosition(
  entries: Array<{ user_id: string; weekly_xp: number }>,
  userId: string,
): number | null {
  const sorted = [...entries].sort((a, b) => b.weekly_xp - a.weekly_xp);
  const index = sorted.findIndex((e) => e.user_id === userId);
  return index === -1 ? null : index + 1;
}

/* ------------------------------------------------------------------ */
/* 3. Mapa de jornada                                                  */
/* ------------------------------------------------------------------ */

export type JourneyState = 'concluida' | 'atual' | 'proxima';

export interface JourneyStep {
  id: string;
  title: string;
  state: JourneyState;
}

/**
 * Trilha da disciplina na ordem recebida, com estado real:
 * concluída = leitura concluída; atual = primeira em andamento
 * (ou a primeira não concluída); próxima = as demais.
 * Sem trava: o estado é só visual, tudo continua clicável.
 */
export function journeySteps(
  apostilas: Array<{ id: string; title: string }>,
  readingProgress: Record<string, { status: string } | undefined>,
): JourneyStep[] {
  const statuses = apostilas.map((a) => readingProgress[a.id]?.status);
  let currentIndex = statuses.findIndex((s) => s === 'em-andamento');
  if (currentIndex === -1) currentIndex = statuses.findIndex((s) => s !== 'concluida');
  return apostilas.map((a, i) => ({
    id: a.id,
    title: a.title,
    state:
      statuses[i] === 'concluida'
        ? 'concluida'
        : i === currentIndex
          ? 'atual'
          : 'proxima',
  }));
}

/* ------------------------------------------------------------------ */
/* 4. Compartilhar conquista                                           */
/* ------------------------------------------------------------------ */

export function certificateShareText(category: string, total: number): string {
  return `Concluí as ${total} apostilas de ${category} na Decode Analytics Academy e liberei meu certificado. Seguimos estudando!`;
}

export function milestoneShareText(label: string): string {
  return `Conquista desbloqueada na Decode Analytics Academy: ${label}. Seguimos estudando!`;
}
