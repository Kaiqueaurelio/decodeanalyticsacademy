import { describe, expect, it, vi } from 'vitest';
import {
  countDueReviews,
  createTimeoutSignal,
  formatBytes,
  isLeagueClosingWindow,
  navigateWithViewTransition,
  reviewReminderKey,
  shouldShowLocalReminder,
} from './modernizacao';

describe('modernização segura', () => {
  it('navega sem view transition quando o navegador não sustenta', () => {
    const navigate = vi.fn();
    navigateWithViewTransition(navigate, '/dashboard');
    expect(navigate).toHaveBeenCalledWith('/dashboard', {});
  });

  it('timeout usa AbortSignal e aborta no prazo', async () => {
    vi.useFakeTimers();
    const { signal, cleanup } = createTimeoutSignal(1000);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(signal.aborted).toBe(true);
    cleanup();
    vi.useRealTimers();
  });

  it('conta só revisões vencidas ou sem data', () => {
    const now = new Date('2026-12-20T22:00:00-03:00');
    expect(countDueReviews([
      { next_review: null },
      { next_review: '2026-12-20T21:00:00-03:00' },
      { next_review: '2026-12-21T09:00:00-03:00' },
      { next_review: 'data-invalida' },
    ], now)).toBe(2);
  });

  it('lembrete local exige opt-in, permissão e revisão vencida', () => {
    expect(shouldShowLocalReminder({
      optIn: true, permission: 'granted', alreadyShown: false, dueCount: 3,
    })).toBe(true);
    expect(shouldShowLocalReminder({
      optIn: false, permission: 'granted', alreadyShown: false, dueCount: 3,
    })).toBe(false);
    expect(shouldShowLocalReminder({
      optIn: true, permission: 'default', alreadyShown: false, dueCount: 3,
    })).toBe(false);
    expect(shouldShowLocalReminder({
      optIn: true, permission: 'granted', alreadyShown: true, dueCount: 3,
    })).toBe(false);
  });

  it('chave do lembrete é por aluno e dia em São Paulo', () => {
    expect(reviewReminderKey('aluno-1', new Date('2026-12-21T01:30:00Z')))
      .toBe('decode_review_reminder_aluno-1_2026-12-20');
  });

  it('janela da liga é domingo à noite em São Paulo', () => {
    expect(isLeagueClosingWindow(new Date('2026-12-20T21:30:00Z'))).toBe(true);
    expect(isLeagueClosingWindow(new Date('2026-12-20T15:30:00Z'))).toBe(false);
    expect(isLeagueClosingWindow(new Date('2026-12-21T21:30:00Z'))).toBe(false);
  });

  it('formata tamanho do download offline', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(1_572_864)).toBe('1,5 MB');
  });
});
