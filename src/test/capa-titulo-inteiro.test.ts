import { describe, expect, it } from 'vitest';
import { buildCoverSvg } from '@/lib/cover-render';

/**
 * Frente C (23/12/2026): capas com título truncado na arte. A capa
 * dinâmica cortava em 4 linhas com '…'; agora a fonte encolhe e o
 * título inteiro aparece (mesma identidade, sem inventar texto).
 */
describe('capa dinâmica com título inteiro', () => {
  const titles = [
    'Arquitetura de Computadores e Desempenho de CPU: MIPS, CPI e Frequência',
    'Introdução às Ferramentas de Análise de Dados e Gestão de Projetos Operacionais',
    'Resumo para o exame Arquitetura de Redes de Computadores: Modelos, Protocolos e Funcionamento',
  ];

  it.each(titles)('não trunca: %s', (title) => {
    const svg = buildCoverSvg({ title, category: 'Teste', semester: 5 });
    expect(svg).not.toContain('…');
    // Todas as palavras do título estão na arte.
    for (const word of title.split(/\s+/)) {
      expect(svg).toContain(word);
    }
  });

  it('título curto mantém o tamanho cheio da identidade', () => {
    const svg = buildCoverSvg({ title: 'Física', category: 'Teste', semester: 1 });
    expect(svg).toContain('font-size="66"');
    expect(svg).toContain('Física');
  });
});
