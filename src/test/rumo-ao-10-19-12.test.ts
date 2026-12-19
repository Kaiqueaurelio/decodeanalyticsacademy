import { describe, expect, it } from 'vitest';
import { cleanLegacyExamMentions, fixKnownAccents } from '@/lib/content-formatting';
import { validatedCourseLink, withValidatedCourseLink } from '@/lib/free-courses-validated';
import { courseHasRealLink } from '@/pages/CoursesPage';

describe('cursos com link real validado', () => {
  const seed = [
    'Python para Análise de Dados',
    'SQL e Banco de Dados Essencial',
    'Fundamentos de Inteligência Artificial',
    'Programação Web com HTML, CSS e JavaScript',
    'Introdução a Redes de Computadores',
    'Segurança Digital para Iniciantes',
  ];
  it('os 6 temas têm link oficial validado', () => {
    for (const title of seed) {
      const link = validatedCourseLink(title);
      expect(link, title).not.toBeNull();
      expect(courseHasRealLink(link!.link_url)).toBe(true);
    }
  });
  it('aplica só quando o cadastro está sem link; link do banco manda', () => {
    const sem = withValidatedCourseLink(
      { title: seed[4], link_url: '#', provider: '', workload: '10h', description: 'x' },
      courseHasRealLink,
    );
    expect(sem.link_url).toContain('netacad.com');
    expect(sem.workload).toBe('22h');
    const com = withValidatedCourseLink(
      { title: seed[4], link_url: 'https://example.com/curso', provider: 'Outro', workload: '9h', description: 'x' },
      courseHasRealLink,
    );
    expect(com.link_url).toBe('https://example.com/curso');
  });
});

describe('menções antigas NP1/NP2 na exibição', () => {
  it('limpa título e corpo sem apagar conteúdo', () => {
    expect(cleanLegacyExamMentions('📘 APOSTILA NP2 — REDES DE REDES COMPUTADORES'))
      .toBe('📘 APOSTILA — REDES DE COMPUTADORES');
    expect(cleanLegacyExamMentions('Objetivo desta apostila (NP1)'))
      .toBe('Objetivo desta apostila');
    expect(cleanLegacyExamMentions('Camadas da pilha e o que a NP1 cobra'))
      .toBe('Camadas da pilha e o que cai na prova');
    expect(cleanLegacyExamMentions('Conclusão — o que revisar para a NP1'))
      .toBe('Conclusão — o que revisar para a prova');
    expect(fixKnownAccents('conteudos da NP2')).not.toContain('NP2');
  });
});
