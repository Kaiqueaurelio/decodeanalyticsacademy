import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  reviewDueCounts,
  studyAgendaItems,
  todayIsoInSaoPaulo,
  weeklyCommunityPrompt,
} from './agenda-estudos';

describe('agenda de estudos', () => {
  it('hoje em America/Sao_Paulo mesmo quando UTC já virou o dia', () => {
    // 21/12/2026 01:30 UTC = 20/12/2026 22:30 em São Paulo (domingo)
    expect(todayIsoInSaoPaulo(new Date('2026-12-21T01:30:00Z'))).toBe('2026-12-20');
  });

  it('soma dias no calendário', () => {
    expect(addDaysIso('2026-12-20', 1)).toBe('2026-12-21');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('conta revisões vencidas/hoje e amanhã pelo next_review real', () => {
    const now = new Date('2026-12-20T15:00:00Z'); // domingo 12h em SP
    const counts = reviewDueCounts(
      [
        null, // sem data = vencida
        '2026-12-19T12:00:00Z', // ontem
        '2026-12-21T02:00:00Z', // hoje 23h em SP
        '2026-12-21T15:00:00Z', // amanhã 12h em SP
        '2026-12-25T15:00:00Z', // depois
      ],
      now,
    );
    expect(counts).toEqual({ today: 3, tomorrow: 1 });
  });

  it('liga e desafio encerram no domingo da semana atual', () => {
    const now = new Date('2026-12-16T15:00:00Z'); // quarta 16/12 em SP
    const items = studyAgendaItems({ now });
    const liga = items.find((i) => i.id === 'liga-domingo');
    const desafio = items.find((i) => i.id === 'desafio-domingo');
    expect(liga?.date).toBe('2026-12-20');
    expect(desafio?.date).toBe('2026-12-20');
    expect(items.some((i) => i.id.startsWith('revisoes'))).toBe(false);
  });

  it('revisões entram com contagem real e ação para flashcards', () => {
    const now = new Date('2026-12-20T15:00:00Z');
    const items = studyAgendaItems({ now, reviewsDueToday: 1, reviewsDueTomorrow: 2 });
    expect(items[0].id).toBe('revisoes-hoje');
    expect(items[0].title).toContain('1 revisão');
    expect(items[0].actionHref).toBe('/flashcards');
    expect(items.find((i) => i.id === 'revisoes-amanha')?.date).toBe('2026-12-21');
  });
});

describe('pergunta da semana da Comunidade', () => {
  it('é a mesma durante a semana inteira e muda na semana seguinte', () => {
    const monday = weeklyCommunityPrompt(new Date('2026-12-14T15:00:00Z'));
    const sunday = weeklyCommunityPrompt(new Date('2026-12-20T15:00:00Z'));
    const nextMonday = weeklyCommunityPrompt(new Date('2026-12-21T15:00:00Z'));
    expect(sunday).toEqual(monday);
    expect(nextMonday.question).not.toBe(monday.question);
    expect(monday.starter.length).toBeGreaterThan(3);
  });
});
