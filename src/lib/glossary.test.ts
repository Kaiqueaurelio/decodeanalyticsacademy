import { describe, expect, it } from 'vitest';
import { extractGlossaryTerms } from './glossary';
describe('extractGlossaryTerms', () => {
  it('extrai tabela do glossário e para no próximo título', () => {
    const c = '## Glossário\n\n| Termo | Significado |\n|---|---|\n| Roteador | Liga redes diferentes |\n| Switch | Liga aparelhos na mesma rede |\n\n## Resumo\n| X | Y |';
    expect(extractGlossaryTerms(c)).toEqual([
      { front: 'Roteador', back: 'Liga redes diferentes' },
      { front: 'Switch', back: 'Liga aparelhos na mesma rede' },
    ]);
  });
  it('sem glossário retorna vazio, sem inventar', () => {
    expect(extractGlossaryTerms('## Introdução\nTexto.')).toEqual([]);
  });
});
