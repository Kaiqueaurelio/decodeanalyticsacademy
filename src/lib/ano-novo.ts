/**
 * Melhorias de Ano Novo — lógica pura, só dado real do aluno.
 *
 * 1. Desafio de janeiro: 21 dias de estudo (1 a 21 de janeiro,
 *    America/Sao_Paulo). Inscrições abrem em dezembro; fora da janela
 *    o estado é honesto (encerrado + próxima edição), sem inventar
 *    participante, dia ou XP. O progresso vem do `study_history`
 *    real e o ranking, só de quem entrou de verdade.
 * 2. Primeira semana guiada: 7 passos clicáveis montados com as
 *    disciplinas/apostilas reais do semestre do aluno; passo feito
 *    só quando o uso real marca (leitura, exercícios, simulado,
 *    comunidade, Ella).
 * 3. Convite pra voltar: dias sem estudar pelo último registro real.
 * 4. Convite de depoimento: só após marco real, dispensável.
 *
 * Nada aqui chama IA, ativa push ou publica em nome de ninguém.
 */
import { addDaysIso, todayIsoInSaoPaulo } from './agenda-estudos';
import { BY_SEMESTER, canonicalSubjectKey } from './subject-semester-map';

const plural = (n: number, singular: string, pluralForm: string) =>
  n === 1 ? singular : pluralForm;

/** Diferença em dias entre duas datas ISO yyyy-mm-dd (b - a). */
export function diffDaysIso(a: string, b: string): number {
  const start = new Date(`${a}T12:00:00Z`).getTime();
  const end = new Date(`${b}T12:00:00Z`).getTime();
  return Math.round((end - start) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* 1. Desafio de janeiro — 21 dias                                     */
/* ------------------------------------------------------------------ */

export const JANUARY_CHALLENGE_DAYS = 21;

export type JanuaryChallengePhase = 'inscricoes' | 'ativo' | 'encerrado';

export interface JanuaryChallengeEdition {
  /** Chave gravada na participação, ex.: "janeiro-2027". */
  edition: string;
  year: number;
  /** yyyy-mm-dd em America/Sao_Paulo. */
  startIso: string;
  endIso: string;
  phase: JanuaryChallengePhase;
  /** Dia atual do desafio (1–21) quando ativo; null fora da janela. */
  dayOfChallenge: number | null;
  /** Inscrições: dias até começar. Ativo: dias que faltam depois de hoje. */
  daysRemaining: number;
  /** Início da próxima edição (quando encerrado ou em inscrições). */
  nextEditionStartIso: string;
  joinOpen: boolean;
}

/**
 * Edição vigente pela data real em America/Sao_Paulo:
 * - dezembro: inscrições da edição de janeiro do ano seguinte;
 * - 1 a 21 de janeiro: desafio ativo;
 * - resto do ano: edição de janeiro encerrada, próxima em janeiro
 *   do ano seguinte — sem fingir que ainda dá pra entrar.
 */
export function januaryChallengeEdition(now = new Date()): JanuaryChallengeEdition {
  const today = todayIsoInSaoPaulo(now);
  const [year, month, day] = today.split('-').map(Number);

  if (month === 12) {
    const editionYear = year + 1;
    const startIso = `${editionYear}-01-01`;
    return {
      edition: `janeiro-${editionYear}`,
      year: editionYear,
      startIso,
      endIso: `${editionYear}-01-${JANUARY_CHALLENGE_DAYS}`,
      phase: 'inscricoes',
      dayOfChallenge: null,
      daysRemaining: diffDaysIso(today, startIso),
      nextEditionStartIso: startIso,
      joinOpen: true,
    };
  }

  if (month === 1 && day <= JANUARY_CHALLENGE_DAYS) {
    return {
      edition: `janeiro-${year}`,
      year,
      startIso: `${year}-01-01`,
      endIso: `${year}-01-${JANUARY_CHALLENGE_DAYS}`,
      phase: 'ativo',
      dayOfChallenge: day,
      daysRemaining: JANUARY_CHALLENGE_DAYS - day,
      nextEditionStartIso: `${year + 1}-01-01`,
      joinOpen: true,
    };
  }

  return {
    edition: `janeiro-${year}`,
    year,
    startIso: `${year}-01-01`,
    endIso: `${year}-01-${JANUARY_CHALLENGE_DAYS}`,
    phase: 'encerrado',
    dayOfChallenge: null,
    daysRemaining: 0,
    nextEditionStartIso: `${year + 1}-01-01`,
    joinOpen: false,
  };
}

export interface StudyDayRow {
  date: string;
  minutes?: number | null;
  exercises?: number | null;
  chapters?: number | null;
  xp?: number | null;
}

export interface JanuaryChallengeProgress {
  /** Dias da janela com estudo real registrado. */
  daysStudied: number;
  /** Dias em que a meta diária de minutos foi batida. */
  goalDays: number;
  /** Sequência de dias estudados dentro da janela, até hoje/ontem. */
  streak: number;
  studiedToday: boolean;
  minutesToday: number;
  totalMinutes: number;
  totalExercises: number;
  percent: number;
}

/** Progresso real do desafio a partir das linhas do study_history. */
export function januaryChallengeProgress(
  rows: StudyDayRow[],
  edition: JanuaryChallengeEdition,
  goalMinutes: number,
  now = new Date(),
): JanuaryChallengeProgress {
  const byDay = new Map<string, { minutes: number; exercises: number; active: boolean }>();
  for (const row of rows) {
    const date = (row.date || '').slice(0, 10);
    if (date < edition.startIso || date > edition.endIso) continue;
    const entry = byDay.get(date) || { minutes: 0, exercises: 0, active: false };
    entry.minutes += Math.max(0, row.minutes || 0);
    entry.exercises += Math.max(0, row.exercises || 0);
    if ((row.minutes || 0) > 0 || (row.exercises || 0) > 0 || (row.chapters || 0) > 0 || (row.xp || 0) > 0) {
      entry.active = true;
    }
    byDay.set(date, entry);
  }

  const studied = [...byDay.entries()].filter(([, e]) => e.active);
  const today = todayIsoInSaoPaulo(now);
  const todayEntry = byDay.get(today);

  // Sequência dentro da janela: conta pra trás de hoje (ou de ontem,
  // se hoje ainda não estudou) sem sair da janela do desafio.
  let streak = 0;
  if (edition.phase !== 'inscricoes') {
    let cursor = today > edition.endIso ? edition.endIso : today;
    if (!byDay.get(cursor)?.active) cursor = addDaysIso(cursor, -1);
    while (cursor >= edition.startIso && byDay.get(cursor)?.active) {
      streak += 1;
      cursor = addDaysIso(cursor, -1);
    }
  }

  const goal = Math.max(1, goalMinutes);
  return {
    daysStudied: studied.length,
    goalDays: studied.filter(([, e]) => e.minutes >= goal).length,
    streak,
    studiedToday: !!todayEntry?.active,
    minutesToday: todayEntry?.minutes || 0,
    totalMinutes: studied.reduce((sum, [, e]) => sum + e.minutes, 0),
    totalExercises: studied.reduce((sum, [, e]) => sum + e.exercises, 0),
    percent: Math.min(100, Math.round((studied.length / JANUARY_CHALLENGE_DAYS) * 100)),
  };
}

export interface ChallengeRankingEntry {
  user_id: string;
  full_name: string;
  days_studied: number;
  xp: number;
  minutes: number;
  exercises: number;
}

/** Ordena o ranking real: dias de estudo, depois XP, depois minutos. */
export function sortChallengeRanking(entries: ChallengeRankingEntry[]): ChallengeRankingEntry[] {
  return [...entries].sort(
    (a, b) =>
      b.days_studied - a.days_studied ||
      b.xp - a.xp ||
      b.minutes - a.minutes ||
      a.full_name.localeCompare(b.full_name),
  );
}

/**
 * Ella cobrando com carinho dentro do app: frase por regra local,
 * só com números reais do desafio. Sem culpa, sem número inventado.
 */
export function challengeEllaMessage(input: {
  edition: JanuaryChallengeEdition;
  joined: boolean;
  goalMinutes: number;
  progress: JanuaryChallengeProgress | null;
}): { message: string; actionLabel: string; actionHref: string } {
  const { edition, joined, goalMinutes, progress } = input;

  if (edition.phase === 'inscricoes') {
    if (!joined) {
      return {
        message: `Ano novo, ritmo novo: são ${JANUARY_CHALLENGE_DAYS} dias de estudo em janeiro, com meta de ${goalMinutes} minutos por dia. Entra comigo? Eu cobro com carinho, todo dia que você abrir o app.`,
        actionLabel: 'Entrar no desafio',
        actionHref: '#desafio-janeiro',
      };
    }
    return {
      message: `Você já está dentro. O desafio começa em ${edition.daysRemaining} ${plural(edition.daysRemaining, 'dia', 'dias')} — até lá, um exercício ou outro já aquece o ritmo.`,
      actionLabel: 'Fazer exercícios',
      actionHref: '/exercicios',
    };
  }

  if (edition.phase === 'encerrado') {
    if (joined && progress && progress.daysStudied > 0) {
      return {
        message: `O desafio de janeiro terminou e você estudou em ${progress.daysStudied} de ${JANUARY_CHALLENGE_DAYS} dias. Isso é constância de verdade — a próxima edição abre em janeiro.`,
        actionLabel: 'Ver a liga da semana',
        actionHref: '/dashboard',
      };
    }
    return {
      message: 'O desafio de janeiro já terminou. A próxima edição abre nas inscrições de dezembro — enquanto isso, a liga da semana segue valendo.',
      actionLabel: 'Ver a liga da semana',
      actionHref: '/dashboard',
    };
  }

  // Ativo.
  if (!joined) {
    return {
      message: `O desafio de janeiro está no dia ${edition.dayOfChallenge} de ${JANUARY_CHALLENGE_DAYS} e ainda dá pra entrar. Meta de ${goalMinutes} minutos por dia, no seu ritmo.`,
      actionLabel: 'Entrar no desafio',
      actionHref: '#desafio-janeiro',
    };
  }
  if (progress?.studiedToday) {
    const streakNote =
      progress.streak >= 2 ? ` Já são ${progress.streak} dias seguidos no desafio.` : '';
    return {
      message: `Hoje já está marcado no desafio.${streakNote} Amanhã eu te espero aqui de novo.`,
      actionLabel: 'Continuar estudando',
      actionHref: '/dashboard#minhas-disciplinas',
    };
  }
  const missedNote =
    progress && edition.dayOfChallenge && progress.daysStudied < edition.dayOfChallenge - 1
      ? ' Dia perdido não apaga o que você já fez — o que conta é voltar.'
      : '';
  return {
    message: `Dia ${edition.dayOfChallenge} de ${JANUARY_CHALLENGE_DAYS} do desafio e hoje ainda não marcou. Que tal ${goalMinutes} minutinhos agora?${missedNote}`,
    actionLabel: 'Estudar agora',
    actionHref: '/exercicios',
  };
}

/* ------------------------------------------------------------------ */
/* 2. Primeira semana guiada — 7 dias                                  */
/* ------------------------------------------------------------------ */

export interface FirstWeekApostila {
  id: string;
  title: string;
  category?: string | null;
  semester?: number | null;
}

export interface FirstWeekStep {
  day: number;
  key: string;
  title: string;
  hint: string;
  href: string;
  done: boolean;
}

export interface FirstWeekPlan {
  steps: FirstWeekStep[];
  doneCount: number;
  /** Primeiro passo ainda não feito (1–7); null se a semana fechou. */
  currentDay: number | null;
  /** Disciplinas reais usadas no caminho, na ordem dos passos. */
  disciplines: string[];
  /** true quando o semestre escolhido não tinha apostila e usamos o acervo geral. */
  usedGeneralCollection: boolean;
}

function pickDisciplineApostilas(
  apostilas: FirstWeekApostila[],
  semester: number | null,
  readingProgress: Record<string, { status: string } | undefined>,
): { picks: Array<{ discipline: string; apostila: FirstWeekApostila }>; usedGeneral: boolean } {
  const real = apostilas.filter((a) => a.id && !a.id.startsWith('placeholder-'));
  let pool = semester ? real.filter((a) => a.semester === semester) : real;
  let usedGeneral = false;
  if (semester && pool.length === 0) {
    pool = real;
    usedGeneral = real.length > 0;
  }

  const byDiscipline = new Map<string, FirstWeekApostila[]>();
  for (const apostila of pool) {
    const discipline = apostila.category?.trim() || 'Geral';
    byDiscipline.set(discipline, [...(byDiscipline.get(discipline) || []), apostila]);
  }

  // Ordem da grade do semestre primeiro; o resto, alfabético.
  const gradeOrder = semester ? BY_SEMESTER[semester] || [] : [];
  const gradeIndex = (discipline: string) => {
    const key = canonicalSubjectKey(discipline);
    const index = gradeOrder.findIndex((subject) => canonicalSubjectKey(subject) === key);
    return index === -1 ? gradeOrder.length : index;
  };
  const disciplines = [...byDiscipline.keys()].sort(
    (a, b) => gradeIndex(a) - gradeIndex(b) || a.localeCompare(b),
  );

  const statusRank = (apostila: FirstWeekApostila) => {
    const status = readingProgress[apostila.id]?.status;
    if (status === 'em-andamento') return 0;
    if (!status || status === 'nao-iniciada') return 1;
    return 2;
  };

  const picks = disciplines.map((discipline) => {
    const options = [...(byDiscipline.get(discipline) || [])].sort(
      (a, b) => statusRank(a) - statusRank(b) || a.title.localeCompare(b.title),
    );
    return { discipline, apostila: options[0] };
  });
  return { picks, usedGeneral };
}

/**
 * Caminho de 7 dias com passos reais e clicáveis. Passo feito só
 * pelo uso real: leitura iniciada/concluída, exercícios respondidos,
 * simulado terminado, post/resposta na Comunidade, visita à Ella.
 * Sem apostila real no acervo, o passo aponta pras disciplinas —
 * nunca inventa material.
 */
export function firstWeekPlan(input: {
  semester: number | null;
  apostilas: FirstWeekApostila[];
  readingProgress: Record<string, { status: string } | undefined>;
  answeredExercises: number;
  ellaVisited: boolean;
  /** null = ainda não sabemos (consulta não voltou); não marca feito. */
  simuladoDone: boolean | null;
  communityDone: boolean | null;
}): FirstWeekPlan {
  const { picks, usedGeneral } = pickDisciplineApostilas(
    input.apostilas,
    input.semester,
    input.readingProgress,
  );
  const started = (apostila?: FirstWeekApostila) =>
    !!apostila && !!input.readingProgress[apostila.id] &&
    input.readingProgress[apostila.id]?.status !== 'nao-iniciada';
  const anyStarted = Object.values(input.readingProgress).some(
    (item) => item && item.status !== 'nao-iniciada',
  );
  const anyCompleted = Object.values(input.readingProgress).some(
    (item) => item?.status === 'concluida',
  );

  const readStep = (
    day: number,
    key: string,
    pick: { discipline: string; apostila: FirstWeekApostila } | undefined,
    fallbackTitle: string,
  ): FirstWeekStep =>
    pick
      ? {
          day,
          key,
          title: `Ler ${pick.discipline}`,
          hint: pick.apostila.title,
          href: `/reader/${pick.apostila.id}`,
          done: started(pick.apostila),
        }
      : {
          day,
          key,
          title: fallbackTitle,
          hint: 'Escolha uma matéria e comece a ler',
          href: '/dashboard#minhas-disciplinas',
          done: anyStarted,
        };

  const first = picks[0];
  const steps: FirstWeekStep[] = [
    readStep(1, 'ler-primeira', first, 'Abrir uma apostila'),
    {
      day: 2,
      key: 'exercicios',
      title: first ? `Exercícios de ${first.discipline}` : 'Fazer 5 exercícios',
      hint:
        input.answeredExercises > 0
          ? `${Math.min(input.answeredExercises, 5)} de 5 feitos`
          : 'Pratique o que leu',
      href: first ? `/exercises/${first.apostila.id}` : '/exercicios',
      done: input.answeredExercises >= 5,
    },
    picks[1]
      ? readStep(3, 'ler-segunda', picks[1], 'Ler outra disciplina')
      : {
          day: 3,
          key: 'exercicios-20',
          title: 'Chegar a 20 exercícios',
          hint: `${Math.min(input.answeredExercises, 20)} de 20 feitos`,
          href: '/exercicios',
          done: input.answeredExercises >= 20,
        },
    {
      day: 4,
      key: 'ella',
      title: 'Perguntar pra Ella',
      hint: 'Tire uma dúvida com a assistente',
      href: '/ella',
      done: input.ellaVisited,
    },
    picks[2]
      ? readStep(5, 'ler-terceira', picks[2], 'Ler outra disciplina')
      : {
          day: 5,
          key: 'fechar-apostila',
          title: 'Fechar uma apostila',
          hint: first ? `Termine “${first.apostila.title}”` : 'Leia uma apostila até o fim',
          href: first ? `/reader/${first.apostila.id}` : '/dashboard#minhas-disciplinas',
          done: anyCompleted,
        },
    {
      day: 6,
      key: 'simulado',
      title: 'Fazer o simulado',
      hint: '20 questões com diagnóstico por disciplina',
      href: '/simulado',
      done: input.simuladoDone === true,
    },
    {
      day: 7,
      key: 'comunidade',
      title: 'Passar na Comunidade',
      hint: 'Responda à pergunta da semana da Ella',
      href: '/comunidade',
      done: input.communityDone === true,
    },
  ];

  const doneCount = steps.filter((step) => step.done).length;
  const current = steps.find((step) => !step.done);
  return {
    steps,
    doneCount,
    currentDay: current ? current.day : null,
    disciplines: picks.slice(0, 3).map((pick) => pick.discipline),
    usedGeneralCollection: usedGeneral,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Convite pra voltar (Comunidade viva)                             */
/* ------------------------------------------------------------------ */

/**
 * Quem está há 3+ dias sem estudar vê um convite de volta com ação
 * real. Sem registro de estudo, não afirmamos ausência nenhuma.
 */
export function comebackState(
  lastStudyIso: string | null | undefined,
  now = new Date(),
): { daysAway: number | null; show: boolean } {
  if (!lastStudyIso) return { daysAway: null, show: false };
  const daysAway = diffDaysIso(lastStudyIso.slice(0, 10), todayIsoInSaoPaulo(now));
  return { daysAway, show: daysAway >= 3 };
}

/* ------------------------------------------------------------------ */
/* 4. Convite de depoimento após marco real                            */
/* ------------------------------------------------------------------ */

export interface TestimonialMilestone {
  key: string;
  label: string;
}

/** Marco real que justifica o convite; null = ainda não é hora. */
export function testimonialMilestone(input: {
  completedApostilas: number;
  answeredExercises: number;
  level?: number;
}): TestimonialMilestone | null {
  if (input.completedApostilas >= 1) {
    return {
      key: 'apostila-concluida',
      label:
        input.completedApostilas === 1
          ? 'Você concluiu sua primeira apostila'
          : `Você já concluiu ${input.completedApostilas} apostilas`,
    };
  }
  if (input.answeredExercises >= 50) {
    return {
      key: 'exercicios-50',
      label: `Você já respondeu ${input.answeredExercises} exercícios`,
    };
  }
  if (input.level && input.level >= 3) {
    return { key: `nivel-${input.level}`, label: `Você chegou ao nível ${input.level}` };
  }
  return null;
}
