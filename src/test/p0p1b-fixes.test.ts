import { describe, expect, it } from 'vitest';
import { bookMatchesSearch, groupBooks, usableCoverUrl } from '../modules/playbooks/components/PlayBooksLibrary';
import type { PBBook } from '../modules/playbooks/types';
import { courseHasRealLink, courseIsReady } from '../pages/CoursesPage';
import { isMarkdownMaterial } from '../pages/BibliotecaPage';
import { newsFallbackSummary } from '../components/news/InAppNewsReader';
import { SUPPORT_FEEDBACK_MAILTO } from '../pages/SupportProjectPage';
import { effectiveJobType, getJobTimePeriods } from '../pages/JobsPage';
import { lessonDateOf, selectLessonForDate } from '../pages/ApostilaDoDiaPage';

const book = (patch: Partial<PBBook>): PBBook => ({
  id: '1', title: 'Redes de Computadores', author: 'Tanenbaum', cover: null,
  format: 'pdf', fileUrl: 'https://x/livro.pdf', pageCount: null, ...patch,
});

describe('Livros: agrupamento, busca e capa', () => {
  it('agrupa o mesmo livro em PDF e EPUB num card só', () => {
    const groups = groupBooks([
      book({ id: 'pdf', format: 'pdf' }),
      book({ id: 'epub', format: 'epub', title: 'Redes de Computadores.epub' }),
      book({ id: 'outro', title: 'Banco de Dados', author: 'Elmasri' }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].variants.map((v) => v.format).sort()).toEqual(['epub', 'pdf']);
  });

  it('busca ignora acento e acha por autor/descrição', () => {
    const b = book({ title: 'Introdução à Programação', description: 'Lógica e algoritmos' });
    expect(bookMatchesSearch(b, 'introducao programacao')).toBe(true);
    expect(bookMatchesSearch(b, 'tanenbaum')).toBe(true);
    expect(bookMatchesSearch(b, 'algoritmos')).toBe(true);
    expect(bookMatchesSearch(b, 'culinaria')).toBe(false);
  });

  it('capa vazia/espaço/null cai no fallback; URL real é mantida', () => {
    expect(usableCoverUrl('')).toBeNull();
    expect(usableCoverUrl('   ')).toBeNull();
    expect(usableCoverUrl('null')).toBeNull();
    expect(usableCoverUrl(null)).toBeNull();
    expect(usableCoverUrl(' https://cdn.exemplo.com/capa.jpg ')).toBe('https://cdn.exemplo.com/capa.jpg');
  });
});

describe('Cursos: link real habilita, placeholder não', () => {
  it('reconhece link real mesmo com status soon', () => {
    expect(courseIsReady({ link_url: 'https://www.cursoemvideo.com/curso/python', status: 'soon' })).toBe(true);
  });
  it('placeholder não habilita', () => {
    expect(courseHasRealLink('#')).toBe(false);
    expect(courseHasRealLink('')).toBe(false);
    expect(courseHasRealLink(null)).toBe(false);
    expect(courseIsReady({ link_url: '#', status: 'available' })).toBe(false);
  });
});

describe('Biblioteca: material .md', () => {
  it('detecta .md em file_path, file_url com query e título', () => {
    expect(isMarkdownMaterial({ file_path: 'aulas/resumo.md' })).toBe(true);
    expect(isMarkdownMaterial({ file_url: 'https://x/resumo.markdown?token=1' })).toBe(true);
    expect(isMarkdownMaterial({ title: 'resumo.md' })).toBe(true);
    expect(isMarkdownMaterial({ file_path: 'aulas/resumo.pdf', title: 'Resumo' })).toBe(false);
  });
});

describe('Notícias: fallback sem duplicar', () => {
  it('resumo igual ao título não repete', () => {
    expect(newsFallbackSummary('Mesmo título', 'Mesmo título')).toBe('');
    expect(newsFallbackSummary('Resumo real da matéria', 'Título')).toBe('Resumo real da matéria');
    expect(newsFallbackSummary('', 'Título')).toBe('');
  });
});

describe('Apoie: feedback', () => {
  it('mailto aponta para o e-mail de suporte existente com assunto', () => {
    expect(SUPPORT_FEEDBACK_MAILTO).toContain('mailto:decodeanalytics@outlook.com.br');
    expect(SUPPORT_FEEDBACK_MAILTO).toContain('subject=');
  });
});

describe('Vagas: mapeamento de filtro', () => {
  const job = (patch: Record<string, unknown>) => ({
    type: 'job', title: 'Dev', description: '', requirements: null, ...patch,
  }) as never;

  it('freelance anunciado no texto entra no filtro Freelance', () => {
    expect(effectiveJobType(job({ description: 'Trabalho freelance por projeto, remoto.' }))).toBe('freelance');
    expect(effectiveJobType(job({ type: 'freelance' }))).toBe('freelance');
    expect(effectiveJobType(job({ description: 'Vaga CLT presencial.' }))).toBe('job');
  });

  it('noite: turno, faixa de horário e segundo turno', () => {
    expect(getJobTimePeriods(job({ description: 'Turno da noite, escala 12x36.' }))).toContain('night');
    expect(getJobTimePeriods(job({ description: 'Horário das 18h às 23h.' }))).toContain('night');
    expect(getJobTimePeriods(job({ description: 'Segundo turno.' }))).toContain('night');
    expect(getJobTimePeriods(job({ description: 'Início às 19h.' }))).toContain('night');
  });

  it('faculdade noturna do aluno não vira turno da vaga; 9h-18h não é noite', () => {
    const periods = getJobTimePeriods(job({
      description: 'Horário das 9h às 18h, compatível com a faculdade no período noturno.',
    }));
    expect(periods).toContain('morning');
    expect(periods).toContain('afternoon');
    expect(periods).not.toContain('night');
  });
});

describe('Aula do dia: fallback última aula real', () => {
  const pages = [
    { id: 'a', lesson_date: '2026-12-15' },
    { id: 'b', lesson_date: '2026-12-17' },
    { id: 'c', lesson_date: null },
  ];
  it('data exata abre direto', () => {
    expect(selectLessonForDate(pages, '2026-12-17')).toEqual({ lesson: pages[1], isExactDate: true });
  });
  it('sem aula hoje, cai para a última anterior com a data dela', () => {
    const selected = selectLessonForDate(pages, '2026-12-19');
    expect(selected?.isExactDate).toBe(false);
    expect(selected?.lesson.id).toBe('b');
    expect(selected?.lesson.lesson_date).toBe('2026-12-17');
  });
  it('data do título manda sobre o carimbo de salvamento', () => {
    expect(lessonDateOf({
      id: 'x', apostila_id: 'y', title: 'Aula 17/12/2026 — Grafos', position: 1,
      saved_date: '2026-12-18', updated_at: '2026-12-18T10:00:00Z', created_at: null,
    })).toBe('2026-12-17');
  });
});
