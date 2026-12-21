import { describe, expect, it } from 'vitest';
import { GABARITOS, findGabaritoSubject } from '@/data/gabaritos';

/**
 * Auditoria de conteúdo dos gabaritos versionados (rodada "rumo ao 10",
 * 21/12/2026): trava os números reais e o estado honesto das questões
 * dependentes de imagem sem letra — nenhuma letra pode ser inventada
 * para preencher lacuna de fonte.
 */
describe('gabaritos versionados', () => {
  const units = GABARITOS.flatMap((subject) =>
    subject.units.map((unit) => ({ subject, unit })),
  );
  const questions = units.flatMap(({ subject, unit }) =>
    unit.questions.map((question) => ({ subject, unit, question })),
  );

  it('cobertura real: 7 disciplinas, 14 unidades, 140 questões', () => {
    expect(GABARITOS).toHaveLength(7);
    expect(units).toHaveLength(14);
    expect(questions).toHaveLength(140);
    for (const { unit } of units) {
      expect(unit.questions.map((q) => q.question)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
  });

  it('resumo de cada unidade bate com as respostas detalhadas', () => {
    for (const { unit } of units) {
      const summary = new Map(
        [...unit.summary.matchAll(/(\d+)-([A-E]|conferir)/g)].map((m) => [Number(m[1]), m[2]]),
      );
      expect(summary.size).toBe(10);
      for (const question of unit.questions) {
        const expected = question.answer === '—' ? 'conferir' : question.answer;
        expect(summary.get(question.question)).toBe(expected);
      }
    }
  });

  it('só Geometria Analítica Unidade I Q5/Q7 estão sem letra, com aviso', () => {
    const semLetra = questions.filter(({ question }) => question.answer === '—');
    expect(semLetra.map(({ subject, unit, question }) => `${subject.name}|${unit.title}|${question.question}`)).toEqual([
      'Geometria Analítica|Questionário Unidade I|5',
      'Geometria Analítica|Questionário Unidade I|7',
    ]);
    for (const { unit } of semLetra) {
      expect(unit.notes?.join(' ')).toContain('não foram preenchidas com letra');
    }
    const comLetra = questions.filter(({ question }) => question.answer !== '—');
    expect(comLetra).toHaveLength(138);
    for (const { question } of comLetra) {
      expect(question.answer).toMatch(/^[A-E]$/);
    }
  });

  it('Segurança da Informação não tem gabarito versionado (nada inventado)', () => {
    expect(findGabaritoSubject('Segurança da Informação')).toBeUndefined();
    expect(findGabaritoSubject('Fundamentos da Segurança da Informação: Teoria e Prática')).toBeUndefined();
  });

  it('busca por nome e código encontra a disciplina certa', () => {
    expect(findGabaritoSubject('Geometria Analítica')?.code).toBe('D50E_13701_D_20262');
    expect(findGabaritoSubject('D105_13701_R_20262')?.name).toBe('Métodos de Pesquisa');
  });
});
