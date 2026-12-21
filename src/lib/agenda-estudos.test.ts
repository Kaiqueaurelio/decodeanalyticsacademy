import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  communityChannelEmptyState,
  isUpcomingEvent,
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

describe('simulado na agenda (janela rolante de 7 dias)', () => {
  const now = new Date('2026-12-16T15:00:00Z'); // quarta 16/12 em SP

  it('sem estado conhecido, não afirma disponibilidade', () => {
    expect(studyAgendaItems({ now }).some((i) => i.id === 'simulado-7dias')).toBe(false);
    expect(studyAgendaItems({ now, simulado: null }).some((i) => i.id === 'simulado-7dias')).toBe(false);
  });

  it('disponível entra com rótulo de janela rolante, sem data fixa', () => {
    const item = studyAgendaItems({ now, simulado: { kind: 'none' } }).find((i) => i.id === 'simulado-7dias');
    expect(item?.dateLabel).toContain('rolante');
    expect(item?.title).toContain('disponível');
    expect(item?.actionHref).toBe('/simulado');
  });

  it('em andamento e feito mostram o dado real do aluno', () => {
    const andamento = studyAgendaItems({ now, simulado: { kind: 'in_progress', answered: 7, total: 20 } })
      .find((i) => i.id === 'simulado-7dias');
    expect(andamento?.title).toContain('7/20');
    const feito = studyAgendaItems({ now, simulado: { kind: 'finished', score: 80 } })
      .find((i) => i.id === 'simulado-7dias');
    expect(feito?.title).toContain('80%');
  });
});

describe('evento cadastrado ainda por vir', () => {
  // 21/12/2026 20:42 em SP = 23:42 UTC
  const now = new Date('2026-12-21T23:42:00Z');

  it('passado some, futuro fica, hoje sem horário vale o dia todo', () => {
    expect(isUpcomingEvent('2026-12-20', null, now)).toBe(false);
    expect(isUpcomingEvent('2026-12-22', '08:00:00', now)).toBe(true);
    expect(isUpcomingEvent('2026-12-21', null, now)).toBe(true);
  });

  it('hoje com horário já passado não aparece como atual', () => {
    expect(isUpcomingEvent('2026-12-21', '19:00:00', now)).toBe(false);
    expect(isUpcomingEvent('2026-12-21', '21:30:00', now)).toBe(true);
  });
});

describe('vazio honesto por canal da Comunidade', () => {
  it('cada canal real tem convite e começos próprios', () => {
    for (const slug of ['geral', 'duvidas', 'provas', 'programacao', 'ia', 'redes', 'off-topic']) {
      const empty = communityChannelEmptyState(slug);
      expect(empty.title.length).toBeGreaterThan(10);
      expect(empty.starters.length).toBeGreaterThanOrEqual(3);
    }
    expect(communityChannelEmptyState('duvidas').title).not.toBe(
      communityChannelEmptyState('programacao').title,
    );
  });

  it('slug desconhecido cai no convite geral, sem inventar canal', () => {
    expect(communityChannelEmptyState('nao-existe')).toEqual(communityChannelEmptyState('geral'));
    expect(communityChannelEmptyState(null)).toEqual(communityChannelEmptyState('geral'));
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
