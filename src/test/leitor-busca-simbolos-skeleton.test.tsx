import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { ApostilaContentBoundary } from '@/components/ApostilaContentBoundary';
import { plainText, searchReaderParts } from '@/lib/reader-search';

/**
 * Frente B do leitor: busca com símbolos literais (A*, C++, x<y) e
 * fim do flash de "modo simplificado" com markdown cru ao abrir.
 */
describe('busca do leitor com símbolos', () => {
  const parts = [
    {
      id: '1',
      title: 'Busca informada',
      chapterTitle: 'Inteligência Artificial',
      moduleTitle: 'NP2',
      // Conteúdo real da apostila: o A* está dentro do negrito.
      content:
        '**Algoritmo A*** — busca que ordena nós por f(n) = g(n) + h(n). ' +
        'A Comutação de pacotes aparece em redes.',
    },
    {
      id: '2',
      title: 'Linguagens',
      content:
        'Em C++ e C# o ponteiro muda; a condição x<y decide o ramo, ' +
        'e a máscara a|b combina bits. Use `vetor[i]` para acessar.',
    },
    {
      id: '3',
      title: 'Grafos',
      content: 'Vértices e arestas formam o grafo; 2 * 3 = 6.',
    },
  ];

  it('acha "Algoritmo A*" e "A*" literalmente, com destaque no trecho', () => {
    for (const query of ['Algoritmo A*', 'A*', 'algoritmo a*']) {
      const hits = searchReaderParts(parts, query);
      expect(hits.map((h) => h.part.id)).toContain('1');
      const hit = hits.find((h) => h.part.id === '1')!;
      expect(hit.snippet).toContain('Algoritmo A*');
      const [a, b] = hit.matchRange!;
      expect(hit.snippet.slice(a, b).toLowerCase()).toContain('a*');
    }
  });

  it('acha "C++", "C#" e "x<y" literalmente', () => {
    expect(searchReaderParts(parts, 'C++').map((h) => h.part.id)).toEqual(['2']);
    expect(searchReaderParts(parts, 'C#').map((h) => h.part.id)).toEqual(['2']);
    const hits = searchReaderParts(parts, 'x<y');
    expect(hits.map((h) => h.part.id)).toEqual(['2']);
    const [a, b] = hits[0].matchRange!;
    expect(hits[0].snippet.slice(a, b)).toBe('x<y');
    // Espaço ao redor do símbolo não impede o encontro.
    expect(searchReaderParts(parts, 'x < y').map((h) => h.part.id)).toEqual(['2']);
    expect(searchReaderParts(parts, 'a|b').map((h) => h.part.id)).toEqual(['2']);
  });

  it('busca comum continua: sem acento, título e termo ausente', () => {
    const hits = searchReaderParts(parts, 'comutacao');
    expect(hits).toHaveLength(1);
    expect(hits[0].part.id).toBe('1');
    const [a, b] = hits[0].matchRange!;
    expect(hits[0].snippet.slice(a, b)).toBe('Comutação');
    expect(searchReaderParts(parts, 'grafos').map((h) => h.part.id)).toContain('3');
    expect(searchReaderParts(parts, 'xilofone')).toEqual([]);
    expect(searchReaderParts(parts, 'a')).toEqual([]);
  });

  it('plainText tira formatação sem apagar símbolo de conteúdo', () => {
    expect(plainText('## Título\n\n**Algoritmo A*** e *itálico*')).toBe(
      'Título Algoritmo A* e itálico',
    );
    expect(plainText('<p>A <strong>Comutação</strong></p>')).toBe('A Comutação');
    expect(plainText('condição x<y e x &lt; z')).toBe('condição x<y e x < z');
    expect(plainText('variavel_minha e `codigo*`')).toBe('variavel_minha e codigo*');
    expect(plainText('[guia](https://exemplo.com) e 2 * 3')).toBe('guia e 2 * 3');
  });
});

describe('carregamento do leitor sem flash de markdown cru', () => {
  const boundary = readFileSync('src/components/ApostilaContentBoundary.tsx', 'utf8');

  it('Suspense mostra skeleton, não o fallback simplificado', () => {
    expect(boundary).toContain('<Suspense fallback={<ReaderSkeleton />}>');
    expect(boundary).not.toContain('fallback={<SimpleFallback');
    expect(boundary).toContain('data-apostila-reader-skeleton="true"');
    expect(boundary).toContain('aria-busy="true"');
    expect(boundary).toContain('motion-safe:animate-pulse');
  });

  it('ao abrir, mostra skeleton sem markdown cru nem aviso simplificado', () => {
    const { container } = render(
      <ApostilaContentBoundary content={'## Título\n\n**Algoritmo A*** — texto da apostila.'} />,
    );
    // Primeiro paint (chunk ainda carregando): skeleton, nada de conteúdo cru.
    expect(container.querySelector('[data-apostila-reader-skeleton="true"]')).not.toBeNull();
    expect(container.textContent).not.toContain('Modo de leitura simplificado');
    expect(container.textContent).not.toContain('**Algoritmo');
    expect(container.textContent).not.toContain('## Título');
  });

  it('aviso honesto continua só na falha real (ErrorBoundary)', () => {
    expect(boundary).toContain('Modo de leitura simplificado ativo');
    expect(boundary).toContain('if (this.state.hasError)');
    expect(boundary).toContain('return <SimpleFallback content={this.props.content} />;');
  });
});
