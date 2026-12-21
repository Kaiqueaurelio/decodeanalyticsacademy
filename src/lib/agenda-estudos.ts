/**
 * Agenda de estudos e pergunta semanal da Comunidade.
 *
 * Só compromissos verdadeiros, derivados de regra/data real do app:
 * - a liga da semana e o desafio semanal rodam de segunda a domingo
 *   (America/Sao_Paulo) e encerram no domingo;
 * - revisões de flashcards vêm do `next_review` real do aluno.
 * Nada de live, aula ou prazo inventado. O simulado semanal é uma
 * janela rolante de 7 dias (mesma regra do card do dashboard: último
 * simulado criado nos últimos 7 dias), sem data fixa de encerramento —
 * entra na agenda com rótulo de janela rolante, nunca como prazo datado.
 */
import { weekBoundsIso } from './gamificacao';
import { weekStartIso } from './study-increments';

const SP = 'America/Sao_Paulo';

/** Data de hoje em America/Sao_Paulo, como yyyy-mm-dd. */
export function todayIsoInSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SP }).format(now);
}

/** Soma dias a uma data ISO yyyy-mm-dd (sem fuso, só calendário). */
export function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Data (yyyy-mm-dd em SP) de um timestamp ISO; null se inválido. */
export function isoDateInSaoPaulo(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: SP }).format(date);
}

/**
 * Revisões vencendo: `today` conta vencidas e as de hoje;
 * `tomorrow` conta só as de amanhã. Sem data = vencida (mesma regra
 * do hook de flashcards: sem next_review está na fila).
 */
export function reviewDueCounts(
  nextReviews: Array<string | null | undefined>,
  now = new Date(),
): { today: number; tomorrow: number } {
  const today = todayIsoInSaoPaulo(now);
  const tomorrow = addDaysIso(today, 1);
  let todayCount = 0;
  let tomorrowCount = 0;
  for (const next of nextReviews) {
    const day = isoDateInSaoPaulo(next);
    if (!day || day <= today) todayCount += 1;
    else if (day === tomorrow) tomorrowCount += 1;
  }
  return { today: todayCount, tomorrow: tomorrowCount };
}

export interface StudyAgendaItem {
  id: string;
  /** yyyy-mm-dd em America/Sao_Paulo (ordenação; ver dateLabel). */
  date: string;
  /**
   * Rótulo exibido no lugar da data, para compromisso sem data fixa
   * (ex.: simulado em janela rolante). Sem isso, exibe a data real.
   */
  dateLabel?: string;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
}

/** Estado real do simulado na janela rolante de 7 dias. */
export type SimuladoAgendaState =
  | { kind: 'none' }
  | { kind: 'in_progress'; answered: number; total: number }
  | { kind: 'finished'; score: number };

/**
 * Evento cadastrado ainda está por vir? Compara data e, quando há
 * horário, a hora atual em America/Sao_Paulo — evento de hoje cujo
 * horário já passou não aparece como compromisso atual. Sem horário,
 * o evento vale o dia inteiro.
 */
export function isUpcomingEvent(
  eventDate: string,
  eventTime: string | null | undefined,
  now = new Date(),
): boolean {
  const today = todayIsoInSaoPaulo(now);
  if (eventDate > today) return true;
  if (eventDate < today) return false;
  if (!eventTime) return true;
  const nowTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: SP, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(now);
  return eventTime.slice(0, 5) > nowTime;
}

const plural = (n: number, singular: string, pluralForm: string) =>
  n === 1 ? singular : pluralForm;

/** Compromissos automáticos da agenda, ordenados por data. */
export function studyAgendaItems(input: {
  now?: Date;
  reviewsDueToday?: number;
  reviewsDueTomorrow?: number;
  /** Omitido/null = estado desconhecido (não afirmar disponibilidade). */
  simulado?: SimuladoAgendaState | null;
}): StudyAgendaItem[] {
  const now = input.now ?? new Date();
  const today = todayIsoInSaoPaulo(now);
  const tomorrow = addDaysIso(today, 1);
  const { end: sunday } = weekBoundsIso(now);
  const items: StudyAgendaItem[] = [];

  if (input.reviewsDueToday && input.reviewsDueToday > 0) {
    items.push({
      id: 'revisoes-hoje',
      date: today,
      title: `${input.reviewsDueToday} ${plural(input.reviewsDueToday, 'revisão de flashcard', 'revisões de flashcards')} pra hoje`,
      description: 'Cartões que venceram ou vencem hoje, pela repetição espaçada.',
      actionLabel: 'Revisar agora',
      actionHref: '/flashcards',
    });
  }
  if (input.reviewsDueTomorrow && input.reviewsDueTomorrow > 0) {
    items.push({
      id: 'revisoes-amanha',
      date: tomorrow,
      title: `${input.reviewsDueTomorrow} ${plural(input.reviewsDueTomorrow, 'revisão de flashcard', 'revisões de flashcards')} amanhã`,
      description: 'Cartões programados para voltar amanhã.',
      actionLabel: 'Ver flashcards',
      actionHref: '/flashcards',
    });
  }
  if (input.simulado) {
    const s = input.simulado;
    items.push({
      id: 'simulado-7dias',
      date: today,
      dateLabel: 'Janela rolante · últimos 7 dias',
      title:
        s.kind === 'in_progress'
          ? `Simulado em andamento: ${s.answered}/${s.total} respondidas`
          : s.kind === 'finished'
            ? `Simulado feito: ${s.score.toFixed(0)}% de acerto`
            : 'Simulado da semana disponível',
      description:
        s.kind === 'in_progress'
          ? 'Continue de onde parou — sem cronômetro, no seu ritmo.'
          : s.kind === 'finished'
            ? 'Veja o diagnóstico por disciplina e o que estudar a seguir.'
            : '20 questões de várias disciplinas, com diagnóstico de fraquezas ao final. Sem data fixa: vale a janela rolante de 7 dias.',
      actionLabel: s.kind === 'in_progress' ? 'Continuar simulado' : s.kind === 'finished' ? 'Ver diagnóstico' : 'Fazer o simulado',
      actionHref: '/simulado',
    });
  }
  items.push({
    id: 'liga-domingo',
    date: sunday,
    title: 'Liga da semana encerra',
    description: 'O XP da semana fecha no domingo e a liga renova na segunda.',
    actionLabel: 'Ver a liga',
    actionHref: '/dashboard',
  });
  items.push({
    id: 'desafio-domingo',
    date: sunday,
    title: 'Desafio da semana termina',
    description: '20 exercícios, 3 partes de apostila e 60 minutos até domingo.',
    actionLabel: 'Fazer exercícios',
    actionHref: '/exercicios',
  });

  const priority: Record<string, number> = {
    'revisoes-hoje': 0,
    'simulado-7dias': 1,
    'revisoes-amanha': 2,
    'liga-domingo': 3,
    'desafio-domingo': 4,
  };
  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || (priority[a.id] ?? 9) - (priority[b.id] ?? 9),
  );
}

/* ------------------------------------------------------------------ */
/* Pergunta da semana da Comunidade (regra local rotativa)             */
/* ------------------------------------------------------------------ */

export interface WeeklyCommunityPrompt {
  question: string;
  /** Texto inicial que preenche o compositor para o aluno revisar. */
  starter: string;
}

const WEEKLY_PROMPTS: WeeklyCommunityPrompt[] = [
  {
    question: 'Qual matéria mais te travou esta semana — e o que destravou?',
    starter: 'Esta semana eu travei em ',
  },
  {
    question: 'Como está sua liga da semana? Quantos XP faltam pra próxima divisão?',
    starter: 'Na liga desta semana eu estou ',
  },
  {
    question: 'O que você aprendeu estudando esta semana que vale compartilhar?',
    starter: 'Esta semana eu aprendi que ',
  },
  {
    question: 'Desafio da semana: o que falta pra você fechar os 20 exercícios?',
    starter: 'No desafio da semana, pra mim falta ',
  },
  {
    question: 'Qual apostila você está lendo agora e o que achou dela?',
    starter: 'Estou lendo a apostila de ',
  },
  {
    question: 'Sequência de estudos: quantos dias seguidos você conseguiu?',
    starter: 'Minha sequência de estudos está em ',
  },
];

/**
 * Pergunta da semana: mesma para toda a turma durante a semana
 * (segunda a domingo em SP) e rotativa entre semanas. Sem IA, sem
 * custo, nada publicado automaticamente — o botão só preenche o
 * compositor para o aluno revisar e publicar se quiser.
 */
export function weeklyCommunityPrompt(now = new Date()): WeeklyCommunityPrompt {
  const start = weekStartIso(now);
  const epochDays = Math.floor(new Date(`${start}T12:00:00Z`).getTime() / 86_400_000);
  const weekIndex = Math.floor(epochDays / 7);
  const index = ((weekIndex % WEEKLY_PROMPTS.length) + WEEKLY_PROMPTS.length) % WEEKLY_PROMPTS.length;
  return WEEKLY_PROMPTS[index];
}

/* ------------------------------------------------------------------ */
/* Vazio honesto por canal da Comunidade                               */
/* ------------------------------------------------------------------ */

export interface ChannelEmptyState {
  title: string;
  /** Começos de frase que só preenchem o compositor (nada automático). */
  starters: string[];
}

const CHANNEL_EMPTY: Record<string, ChannelEmptyState> = {
  geral: {
    title: 'Conta pra turma: o que você estuda e o que mais te trava hoje?',
    starters: ['Me apresento: estudo ', 'Hoje aprendi que ', 'Minha meta da semana é '],
  },
  duvidas: {
    title: 'Travou em algum conteúdo? Conta onde parou.',
    starters: ['Minha dúvida é ', 'Travei em ', 'Alguém sabe explicar '],
  },
  provas: {
    title: 'Tem prova ou trabalho chegando? Compartilha o prazo e monta grupo de estudo.',
    starters: ['Minha próxima prova é de ', 'Estou estudando pra ', 'Alguém quer revisar comigo '],
  },
  programacao: {
    title: 'O que você aprendeu estudando hoje?',
    starters: ['Hoje aprendi que ', 'Estou construindo ', 'Travei neste código: '],
  },
  ia: {
    title: 'O que você testou ou leu sobre IA esta semana?',
    starters: ['Testei ', 'Li sobre ', 'Minha dúvida sobre IA é '],
  },
  redes: {
    title: 'Redes, sistemas operacionais ou infra: onde você travou?',
    starters: ['Minha dúvida é ', 'Estou estudando ', 'Hoje entendi que '],
  },
  'off-topic': {
    title: 'Papo livre: o que você anda fazendo fora dos estudos?',
    starters: ['Fora dos estudos, eu ', 'Recomendo ', 'Alguém mais '],
  },
};

/** Convite do canal vazio, pelo slug real do banco (padrão honesto). */
export function communityChannelEmptyState(slug: string | null | undefined): ChannelEmptyState {
  return CHANNEL_EMPTY[slug || ''] || CHANNEL_EMPTY.geral;
}
