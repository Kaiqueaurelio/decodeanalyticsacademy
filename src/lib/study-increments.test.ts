import { describe, expect, it } from 'vitest';
import { certificateEligible, formatFocusTime, srsNextIntervalDays, weeklyProgress } from './study-increments';

describe('study-increments', () => {
  it('SRS cresce a cada acerto e volta a 1 dia no difícil', () => {
    expect(srsNextIntervalDays(0, 'easy')).toBe(7);
    expect(srsNextIntervalDays(7, 'easy')).toBe(17);
    expect(srsNextIntervalDays(7, 'medium')).toBe(11);
    expect(srsNextIntervalDays(30, 'hard')).toBe(1);
  });
  it('desafio semanal usa totais reais', () => {
    const p = weeklyProgress({ exercises: 20, chapters: 3, minutes: 30 });
    expect(p.complete).toBe(false);
    expect(p.overall).toBe(83);
  });
  it('certificado exige disciplina inteira concluída', () => {
    expect(certificateEligible(['concluida', 'concluida'])).toBe(true);
    expect(certificateEligible(['concluida', 'em-andamento'])).toBe(false);
    expect(certificateEligible([])).toBe(false);
  });
  it('timer do foco', () => {
    expect(formatFocusTime(65)).toBe('01:05');
  });
});
