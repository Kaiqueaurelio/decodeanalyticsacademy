import { describe, expect, it } from 'vitest';
import { dailyGoalProgress, masteryByDiscipline, masteryLevel, reviewForecast, streakWithFreezes } from './ritmo-estudo';

const today = new Date('2026-12-20T15:00:00Z');
const day = (offset: number) => new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10);

describe('streakWithFreezes', () => {
  it('conta dias seguidos reais', () => {
    expect(streakWithFreezes([day(0), day(1), day(2)], today).streak).toBe(3);
  });
  it('folga conquistada salva um dia perdido após 7 dias', () => {
    const days = [0, 1, 2, 3, 4, 5, 6, 8].map(day); // faltou o dia 7
    const result = streakWithFreezes(days, today);
    expect(result.freezesUsed).toBe(1);
    expect(result.streak).toBe(9);
  });
  it('sem estudo, sequência zero', () => {
    expect(streakWithFreezes([], today).streak).toBe(0);
  });
});

describe('mastery', () => {
  it('níveis por fração concluída', () => {
    expect(masteryLevel(10, 0, 0)).toBe('nao-iniciado');
    expect(masteryLevel(10, 1, 2)).toBe('tentando');
    expect(masteryLevel(10, 4, 0)).toBe('familiar');
    expect(masteryLevel(10, 8, 0)).toBe('proficiente');
    expect(masteryLevel(10, 10, 0)).toBe('dominado');
  });
  it('agrupa por disciplina e ignora não iniciadas', () => {
    const result = masteryByDiscipline(
      [{ id: '1', category: 'Redes' }, { id: '2', category: 'Redes' }, { id: '3', category: 'IA' }],
      { '1': { status: 'concluida' }, '2': { status: 'em_andamento' } },
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ category: 'Redes', percent: 50, level: 'familiar' });
  });
});

describe('dailyGoalProgress e reviewForecast', () => {
  it('meta diária real', () => {
    expect(dailyGoalProgress(15, 20)).toEqual({ percent: 75, complete: false, remaining: 5 });
    expect(dailyGoalProgress(25, 20).complete).toBe(true);
  });
  it('previsão de revisões por data real', () => {
    const forecast = reviewForecast([null, day(0), new Date(today.getTime() + 86_400_000).toISOString(), new Date(today.getTime() + 30 * 86_400_000).toISOString()], today);
    expect(forecast[0].count).toBe(2);
    expect(forecast[1].count).toBe(1);
    expect(forecast.reduce((s, b) => s + b.count, 0)).toBe(3);
  });
});
