import { describe, expect, it } from 'vitest';
import {
  certificateShareText,
  companionMessage,
  journeySteps,
  leagueDivision,
  leaguePosition,
  milestoneCelebrations,
  milestoneShareText,
  pendingCelebration,
  weekBoundsIso,
} from './gamificacao';

describe('Ella companheira — seleção de mensagem', () => {
  it('marco perto no desafio da semana tem prioridade, com número real', () => {
    const msg = companionMessage({
      weeklyRemaining: { exercises: 3, chapters: 2, minutes: 40 },
      lastApostilaTitle: 'Redes de Computadores',
      lastApostilaHref: '/reader/abc',
      streakDays: 4,
      totalAnswered: 50,
    });
    expect(msg.message).toContain('Faltam 3 exercícios');
    expect(msg.actionLabel).toBe('Fazer os 3 exercícios');
    expect(msg.actionHref).toBe('/exercicios');
  });

  it('singular quando falta 1 exercício', () => {
    const msg = companionMessage({
      weeklyRemaining: { exercises: 1, chapters: 0, minutes: 0 },
      totalAnswered: 10,
    });
    expect(msg.message).toContain('Faltam 1 exercício');
    expect(msg.actionLabel).toBe('Fazer o exercício');
  });

  it('desafio cumprido comemora sem inventar número', () => {
    const msg = companionMessage({ weeklyComplete: true, totalAnswered: 30 });
    expect(msg.message).toContain('Desafio da semana cumprido');
  });

  it('retoma onde parou citando a apostila e a sequência reais', () => {
    const msg = companionMessage({
      weeklyRemaining: { exercises: 15, chapters: 3, minutes: 60 },
      lastApostilaTitle: 'Sistemas Operacionais',
      lastApostilaHref: '/reader/xyz',
      streakDays: 5,
      totalAnswered: 20,
    });
    expect(msg.message).toContain('Sistemas Operacionais');
    expect(msg.message).toContain('5 dias seguidos');
    expect(msg.actionLabel).toBe('Continuar de onde parou');
    expect(msg.actionHref).toBe('/reader/xyz');
  });

  it('sem dado de semana nem apostila, usa sequência e folga reais', () => {
    const msg = companionMessage({ streakDays: 9, freezesAvailable: 1, totalAnswered: 80 });
    expect(msg.message).toContain('9 dias seguidos');
    expect(msg.message).toContain('1 folga guardada');
  });

  it('aluno novo recebe boas-vindas sem número inventado', () => {
    const msg = companionMessage({ totalAnswered: 0 });
    expect(msg.message).toContain('Sou a Ella');
    expect(msg.message).not.toMatch(/\d/);
  });

  it('sem nenhum dado, frase genérica segura', () => {
    const msg = companionMessage({ totalAnswered: 12, overallProgress: 30 });
    expect(msg.message).toContain('Bom te ver de volta');
  });
});

describe('Comemoração de marco real', () => {
  it('gera marcos de disciplina, nível e sequência', () => {
    const celebrations = milestoneCelebrations({
      level: 4,
      streakDays: 15,
      completedDisciplines: ['Banco de Dados'],
    });
    expect(celebrations.map((c) => c.key)).toEqual([
      'disciplina:Banco de Dados',
      'nivel:4',
      'sequencia:14',
    ]);
  });

  it('nível 1 e sequência curta não comemoram', () => {
    expect(milestoneCelebrations({ level: 1, streakDays: 6 })).toEqual([]);
  });

  it('pendente é o primeiro não visto; dispensar marca todos', () => {
    const celebrations = milestoneCelebrations({
      level: 3,
      completedDisciplines: ['Redes'],
    });
    const first = pendingCelebration(celebrations, []);
    expect(first.celebration?.key).toBe('disciplina:Redes');
    expect(first.allKeys).toEqual(['disciplina:Redes', 'nivel:3']);
    const afterDismiss = pendingCelebration(celebrations, first.allKeys);
    expect(afterDismiss.celebration).toBeNull();
  });
});

describe('Liga da semana — faixas e semana', () => {
  it('divisão por faixa de XP semanal e distância pra próxima', () => {
    expect(leagueDivision(0)).toEqual({
      current: null,
      next: { name: 'Bronze', minXp: 1 },
      xpToNext: 1,
    });
    expect(leagueDivision(99).current?.name).toBe('Bronze');
    expect(leagueDivision(99).xpToNext).toBe(1);
    expect(leagueDivision(100).current?.name).toBe('Prata');
    expect(leagueDivision(260).current?.name).toBe('Ouro');
    expect(leagueDivision(260).next?.name).toBe('Platina');
    expect(leagueDivision(260).xpToNext).toBe(240);
    expect(leagueDivision(5000).current?.name).toBe('Diamante');
    expect(leagueDivision(5000).next).toBeNull();
    expect(leagueDivision(5000).xpToNext).toBe(0);
  });

  it('semana vai de segunda a domingo em America/Sao_Paulo', () => {
    // Domingo 20/12/2026 19h em São Paulo = 22h UTC.
    expect(weekBoundsIso(new Date('2026-12-20T22:00:00Z'))).toEqual({
      start: '2026-12-14',
      end: '2026-12-20',
    });
    // Segunda 21/12/2026 01h em São Paulo = 04h UTC: semana nova.
    expect(weekBoundsIso(new Date('2026-12-21T04:00:00Z'))).toEqual({
      start: '2026-12-21',
      end: '2026-12-27',
    });
    // Domingo 23h30 em São Paulo ainda é a semana que termina.
    expect(weekBoundsIso(new Date('2026-12-21T02:30:00Z'))).toEqual({
      start: '2026-12-14',
      end: '2026-12-20',
    });
  });

  it('posição na liga pela lista ordenada', () => {
    const entries = [
      { user_id: 'a', weekly_xp: 50 },
      { user_id: 'b', weekly_xp: 120 },
      { user_id: 'c', weekly_xp: 80 },
    ];
    expect(leaguePosition(entries, 'b')).toBe(1);
    expect(leaguePosition(entries, 'c')).toBe(2);
    expect(leaguePosition(entries, 'a')).toBe(3);
    expect(leaguePosition(entries, 'z')).toBeNull();
  });
});

describe('Mapa de jornada — estados reais sem trava', () => {
  const apostilas = [
    { id: '1', title: 'Introdução' },
    { id: '2', title: 'Conceitos' },
    { id: '3', title: 'Prática' },
    { id: '4', title: 'Revisão' },
  ];

  it('atual é a primeira em andamento', () => {
    const steps = journeySteps(apostilas, {
      '1': { status: 'concluida' },
      '2': { status: 'em-andamento' },
    });
    expect(steps.map((s) => s.state)).toEqual(['concluida', 'atual', 'proxima', 'proxima']);
  });

  it('sem andamento, atual é a primeira não concluída', () => {
    const steps = journeySteps(apostilas, { '1': { status: 'concluida' } });
    expect(steps.map((s) => s.state)).toEqual(['concluida', 'atual', 'proxima', 'proxima']);
  });

  it('tudo concluído: nenhuma atual', () => {
    const progress = Object.fromEntries(
      apostilas.map((a) => [a.id, { status: 'concluida' }]),
    );
    expect(journeySteps(apostilas, progress).every((s) => s.state === 'concluida')).toBe(true);
  });

  it('nada iniciado: primeira é a atual, resto próxima (clicável)', () => {
    const steps = journeySteps(apostilas, {});
    expect(steps.map((s) => s.state)).toEqual(['atual', 'proxima', 'proxima', 'proxima']);
  });
});

describe('Compartilhar conquista — texto', () => {
  it('certificado cita disciplina e total reais', () => {
    expect(certificateShareText('Banco de Dados', 6)).toContain('6 apostilas de Banco de Dados');
  });

  it('conquista cita o rótulo real', () => {
    expect(milestoneShareText('50 exercícios respondidos')).toContain('50 exercícios respondidos');
  });
});
