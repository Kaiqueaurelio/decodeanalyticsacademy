import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GabaritoSection } from '@/components/GabaritoSection';
import { GABARITOS, gabaritoQuestionFlags } from '@/data/gabaritos';

/**
 * Frente C (23/12/2026): gabarito honesto na UI — Q5/Q7 de Geometria
 * Analítica sem letra já tinham badge; Q6 (sem enunciado) e questões
 * dependentes de imagem não tinham aviso por questão. Nada inventado.
 */
describe('gabaritos — sinalização honesta de lacunas', () => {
  const geometria = GABARITOS.find((s) => s.name === 'Geometria Analítica')!;
  const unidadeI = geometria.units[0];

  it('flags derivadas: Q5/Q7 sem letra, Q6 sem enunciado', () => {
    const byNumber = new Map(unidadeI.questions.map((q) => [q.question, q]));
    expect(gabaritoQuestionFlags(byNumber.get(5)!, unidadeI.notes)).toContain('sem-letra');
    expect(gabaritoQuestionFlags(byNumber.get(7)!, unidadeI.notes)).toContain('sem-letra');
    const q6 = gabaritoQuestionFlags(byNumber.get(6)!, unidadeI.notes);
    expect(q6).toContain('sem-enunciado');
    expect(q6).not.toContain('sem-letra');
    expect(byNumber.get(6)!.answer).toBe('E');
  });

  it('questão de imagem ausente é sinalizada sem inventar imagem', () => {
    const unidadeII = geometria.units[1];
    const q1 = unidadeII.questions[0];
    expect(gabaritoQuestionFlags(q1, unidadeII.notes)).toContain('depende-imagem');
  });

  it('UI mostra Sem letra, Sem enunciado e Depende de imagem', () => {
    const html = renderToStaticMarkup(<GabaritoSection subject="Geometria Analítica" />);
    expect(html).toContain('Sem letra');
    expect(html).toContain('Sem enunciado');
    expect(html).toContain('Depende de imagem');
    expect(html).toContain('a letra não foi inventada');
    expect(html).toContain('enunciado não preservado na fonte');
    // Resumo honesto continua: 5-conferir e 7-conferir, sem letra inventada.
    expect(html).toContain('5-conferir');
    expect(html).toContain('7-conferir');
  });

  it('disciplina completa não ganha badge de lacuna indevido', () => {
    const html = renderToStaticMarkup(<GabaritoSection subject="Métodos de Pesquisa" />);
    expect(html).not.toContain('Sem letra');
    expect(html).not.toContain('Sem enunciado');
    expect(html).not.toContain('Depende de imagem');
  });
});
