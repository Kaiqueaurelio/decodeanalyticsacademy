import { describe, expect, it } from 'vitest';
import { examPlan, milestones, speechChunks } from './free-features';
describe('free-features', () => {
  it('plano por data', () => {
    const p = examPlan('2026-12-30', 56, 6, new Date('2026-12-20T12:00:00'));
    expect(p).toEqual({ daysLeft: 10, remaining: 50, perDay: 5, overdue: false });
  });
  it('conquistas reais', () => {
    const m = milestones({ answered: 50, completed: 1, started: 3 });
    expect(m.filter((x) => x.unlocked).map((x) => x.id)).toEqual(['first-read', 'first-done', 'ex-50']);
  });
  it('audio em trechos', () => {
    expect(speechChunks('# Título. Primeira frase! Segunda frase?').join(' ')).toContain('Primeira frase!');
  });
});
