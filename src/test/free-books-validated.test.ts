import { describe, expect, it } from 'vitest';
import { validatedBookFor } from '@/lib/free-books-validated';

describe('livros gratuitos validados', () => {
  it('cobre os 14 títulos sem arquivo com fonte legal https/http', () => {
    const titles = [
      'aplicacoes de machine learning', 'linguagem c avancado', 'arduino guia do iniciante',
      'java e orientacao a objetos', 'sistemas operacionais conceitos e mecanismos',
      'computacao matematica discreta', 'a internet das coisas',
      'inteligencia artificial avancos e tendencias', 'logica de programacao para iniciantes',
      'introducao a algoritmos e programacao', 'algoritmos e programacao',
      'algoritmos e estruturas de dados 1', 'inteligencia artificial', 'pentest em aplicacoes web',
    ];
    for (const t of titles) {
      const v = validatedBookFor(t);
      expect(v, t).toBeTruthy();
      expect(v!.url).toMatch(/^https?:\/\//);
      expect(v!.source.length).toBeGreaterThan(3);
    }
  });
  it('título desconhecido não inventa link', () => {
    expect(validatedBookFor('livro qualquer')).toBeNull();
  });
});
