import { describe, expect, it } from 'vitest';
import { parseImportedApostila } from './apostila-import';

describe('parseImportedApostila', () => {
  it('importa Markdown e usa o primeiro título', () => {
    const parsed = parseImportedApostila('aula.md', '# Banco de Dados\n\nConteúdo da aula.');
    expect(parsed.title).toBe('Banco de Dados');
    expect(parsed.content).toContain('Conteúdo da aula.');
  });

  it('importa texto puro com título do nome do arquivo', () => {
    const parsed = parseImportedApostila('redes-de-computadores.txt', 'Texto da apostila.');
    expect(parsed.title).toBe('Redes De Computadores');
  });

  it('converte HTML sem scripts', () => {
    const parsed = parseImportedApostila('aula.html', '<h1>HTML</h1><script>alert(1)</script><p>Texto &amp; mais</p>');
    expect(parsed.title).toBe('HTML');
    expect(parsed.content).toContain('Texto & mais');
    expect(parsed.content).not.toContain('alert');
  });

  it('importa JSON com páginas', () => {
    const parsed = parseImportedApostila('aula.json', JSON.stringify({
      title: 'Grafos',
      pages: [{ title: 'Introdução', content: 'Texto inicial.' }],
    }));
    expect(parsed.title).toBe('Grafos');
    expect(parsed.content).toContain('## Introdução');
  });

  it('recusa formato não suportado e arquivo vazio', () => {
    expect(() => parseImportedApostila('aula.pdf', 'x')).toThrow('Formato não suportado');
    expect(() => parseImportedApostila('aula.md', '   ')).toThrow('vazio');
  });
});
