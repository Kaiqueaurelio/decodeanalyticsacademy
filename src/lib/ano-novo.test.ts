import { describe, expect, it } from 'vitest';
import {
  challengeEllaMessage,
  comebackState,
  firstWeekPlan,
  januaryChallengeEdition,
  januaryChallengeProgress,
  sortChallengeRanking,
  testimonialMilestone,
} from './ano-novo';

// Datas ao meio-dia UTC caem no mesmo dia em America/Sao_Paulo.
const at = (iso: string) => new Date(`${iso}T15:00:00Z`);

describe('desafio de janeiro — janela honesta', () => {
  it('dezembro abre inscrição da edição de janeiro seguinte', () => {
    const edition = januaryChallengeEdition(at('2026-12-31'));
    expect(edition.edition).toBe('janeiro-2027');
    expect(edition.phase).toBe('inscricoes');
    expect(edition.startIso).toBe('2027-01-01');
    expect(edition.endIso).toBe('2027-01-21');
    expect(edition.joinOpen).toBe(true);
    expect(edition.daysRemaining).toBe(1);
  });

  it('1 a 21 de janeiro está ativo com o dia certo', () => {
    const edition = januaryChallengeEdition(at('2027-01-10'));
    expect(edition.phase).toBe('ativo');
    expect(edition.dayOfChallenge).toBe(10);
    expect(edition.daysRemaining).toBe(11);
  });

  it('depois de 21 de janeiro encerra sem fingir inscrição aberta', () => {
    const edition = januaryChallengeEdition(at('2027-03-15'));
    expect(edition.phase).toBe('encerrado');
    expect(edition.edition).toBe('janeiro-2027');
    expect(edition.joinOpen).toBe(false);
    expect(edition.nextEditionStartIso).toBe('2028-01-01');
  });
});

describe('desafio de janeiro — progresso real', () => {
  const edition = januaryChallengeEdition(at('2027-01-10'));

  it('conta só dias da janela com estudo real e meta batida', () => {
    const progress = januaryChallengeProgress(
      [
        { date: '2026-12-31', minutes: 60, exercises: 10 },
        { date: '2027-01-08', minutes: 25, exercises: 3 },
        { date: '2027-01-09', minutes: 5, exercises: 0 },
        { date: '2027-01-10', minutes: 0, exercises: 0 },
        { date: '2027-02-01', minutes: 90, exercises: 20 },
      ],
      edition,
      20,
      at('2027-01-10'),
    );
    expect(progress.daysStudied).toBe(2);
    expect(progress.goalDays).toBe(1);
    expect(progress.studiedToday).toBe(false);
    expect(progress.streak).toBe(2);
    expect(progress.totalMinutes).toBe(30);
  });

  it('sequência quebra em dia sem estudo dentro da janela', () => {
    const progress = januaryChallengeProgress(
      [
        { date: '2027-01-05', minutes: 20 },
        { date: '2027-01-07', minutes: 20 },
        { date: '2027-01-08', minutes: 20 },
      ],
      edition,
      20,
      at('2027-01-08'),
    );
    expect(progress.streak).toBe(2);
    expect(progress.studiedToday).toBe(true);
  });

  it('ranking ordena por dias, depois XP', () => {
    const sorted = sortChallengeRanking([
      { user_id: 'a', full_name: 'Ana', days_studied: 3, xp: 900, minutes: 90, exercises: 10 },
      { user_id: 'b', full_name: 'Bia', days_studied: 5, xp: 10, minutes: 50, exercises: 2 },
      { user_id: 'c', full_name: 'Caio', days_studied: 3, xp: 950, minutes: 10, exercises: 1 },
    ]);
    expect(sorted.map((entry) => entry.user_id)).toEqual(['b', 'c', 'a']);
  });

  it('Ella cobra com carinho e número real, sem culpa', () => {
    const progress = januaryChallengeProgress(
      [{ date: '2027-01-02', minutes: 20 }],
      edition,
      20,
      at('2027-01-10'),
    );
    const msg = challengeEllaMessage({ edition, joined: true, goalMinutes: 20, progress });
    expect(msg.message).toContain('Dia 10 de 21');
    expect(msg.message).toContain('20 minutinhos');
    expect(msg.message).toContain('Dia perdido não apaga');
  });

  it('encerrado com participação mostra o resultado real', () => {
    const closed = januaryChallengeEdition(at('2027-02-01'));
    const progress = januaryChallengeProgress(
      [
        { date: '2027-01-03', minutes: 20 },
        { date: '2027-01-04', minutes: 20 },
      ],
      closed,
      20,
      at('2027-02-01'),
    );
    const msg = challengeEllaMessage({ edition: closed, joined: true, goalMinutes: 20, progress });
    expect(msg.message).toContain('2 de 21 dias');
  });
});

describe('primeira semana guiada', () => {
  const apostilas = [
    { id: 'a1', title: 'Lógica — parte 1', category: 'Logica de Programacao', semester: 1 },
    { id: 'a2', title: 'Discreta — parte 1', category: 'Matematica Discreta', semester: 1 },
    { id: 'a3', title: 'Intro — parte 1', category: 'Introducao a Computacao', semester: 1 },
    { id: 'a4', title: 'Redes', category: 'Redes de Computadores I', semester: 4 },
    { id: 'placeholder-1-0', title: 'Caderno placeholder', category: 'Logica de Programacao', semester: 1 },
  ];

  it('monta 7 passos com disciplinas reais do semestre, na ordem da grade', () => {
    const plan = firstWeekPlan({
      semester: 1,
      apostilas,
      readingProgress: {},
      answeredExercises: 0,
      ellaVisited: false,
      simuladoDone: null,
      communityDone: null,
    });
    expect(plan.steps).toHaveLength(7);
    expect(plan.steps[0].href).toBe('/reader/a1');
    expect(plan.steps[1].href).toBe('/exercises/a1');
    expect(plan.steps[2].href).toBe('/reader/a2');
    expect(plan.steps[4].href).toBe('/reader/a3');
    expect(plan.currentDay).toBe(1);
    expect(plan.usedGeneralCollection).toBe(false);
  });

  it('passo feito só pelo uso real', () => {
    const plan = firstWeekPlan({
      semester: 1,
      apostilas,
      readingProgress: { a1: { status: 'em-andamento' } },
      answeredExercises: 7,
      ellaVisited: true,
      simuladoDone: false,
      communityDone: null,
    });
    expect(plan.steps.map((step) => step.done)).toEqual([
      true, true, false, true, false, false, false,
    ]);
    expect(plan.doneCount).toBe(3);
    expect(plan.currentDay).toBe(3);
  });

  it('semestre sem apostila usa o acervo geral e avisa', () => {
    const plan = firstWeekPlan({
      semester: 8,
      apostilas,
      readingProgress: {},
      answeredExercises: 0,
      ellaVisited: false,
      simuladoDone: null,
      communityDone: null,
    });
    expect(plan.usedGeneralCollection).toBe(true);
    expect(plan.steps[0].href).toMatch(/^\/reader\//);
  });

  it('acervo vazio não inventa apostila', () => {
    const plan = firstWeekPlan({
      semester: null,
      apostilas: [],
      readingProgress: {},
      answeredExercises: 0,
      ellaVisited: false,
      simuladoDone: null,
      communityDone: null,
    });
    expect(plan.steps[0].href).toBe('/dashboard#minhas-disciplinas');
    expect(plan.steps[1].href).toBe('/exercicios');
    expect(plan.disciplines).toEqual([]);
  });
});

describe('convites honestos', () => {
  it('volta só aparece com 3+ dias sem estudo real', () => {
    expect(comebackState('2027-01-01', at('2027-01-03')).show).toBe(false);
    expect(comebackState('2027-01-01', at('2027-01-05'))).toEqual({ daysAway: 4, show: true });
    expect(comebackState(null, at('2027-01-05')).show).toBe(false);
  });

  it('depoimento só após marco real', () => {
    expect(testimonialMilestone({ completedApostilas: 0, answeredExercises: 10, level: 1 })).toBeNull();
    expect(
      testimonialMilestone({ completedApostilas: 1, answeredExercises: 0 })?.key,
    ).toBe('apostila-concluida');
    expect(
      testimonialMilestone({ completedApostilas: 0, answeredExercises: 60 })?.label,
    ).toContain('60 exercícios');
  });
});
