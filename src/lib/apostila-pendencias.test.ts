import { describe, expect, it } from 'vitest';
import { auditApostilaPendencias, countByApostila } from './apostila-pendencias';

describe('auditApostilaPendencias', () => {
  it('marca glossário, exercícios, materiais e conteúdo faltantes', () => {
    const [row] = auditApostilaPendencias(
      [{ id: '1', title: 'Teste', category: 'ENEM', published: true, content: 'curto' }],
      { '1': 2 },
      {},
    );
    expect(row.missing).toEqual(['Glossário', 'Exercícios (2/5)', 'Materiais', 'Conteúdo']);
  });

  it('apostila completa não tem pendências', () => {
    const content = `## Glossário\n${'conteúdo '.repeat(20)}`;
    const [row] = auditApostilaPendencias(
      [{ id: '1', title: 'Ok', category: 'CC', published: true, content }],
      { '1': 5 },
      { '1': 1 },
    );
    expect(row.missing).toEqual([]);
  });

  it('conta vínculos por apostila ignorando nulos', () => {
    expect(countByApostila([{ apostila_id: 'a' }, { apostila_id: 'a' }, { apostila_id: null }])).toEqual({ a: 2 });
  });
});
