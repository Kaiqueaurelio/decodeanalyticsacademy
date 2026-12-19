import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApostilaContentRenderer } from './ApostilaContentRenderer';

describe('ApostilaContentRenderer', () => {
  it('renderiza expoentes e índices escritos em texto puro', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'A função f(x) = x^2 cresce como 2^10, o termo a_n e x^{n+1} também aparecem.'} />,
    );

    expect([...container.querySelectorAll('sup')].map((node) => node.textContent)).toEqual(['2', '10', 'n+1']);
    expect(container.querySelector('sub')?.textContent).toBe('n');
    expect(container.textContent).not.toContain('x^2');
  });

  it('mantém tabelas HTML como blocos válidos fora de parágrafos', () => {
    const { container } = render(
      <ApostilaContentRenderer
        content={`# Android Runtime\n\nIntrodução ao tema.\n\n<table><thead><tr><th>Camada</th><th>Função</th></tr></thead><tbody><tr><td>ART</td><td>Executa o bytecode.</td></tr></tbody></table>\n\nConclusão.`}
      />,
    );

    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelector('th')?.textContent).toBe('Camada');
    expect(table?.querySelector('td')?.textContent).toBe('ART');
    expect(table?.closest('p')).toBeNull();
    expect(container.textContent).toContain('Conclusão.');
  });

  it.each([
    {
      label: 'HTML completo clonado',
      table: '<table><thead><tr><th>Processo</th><th>Estado</th></tr></thead><tbody><tr><td>Chrome</td><td>Em execução</td></tr></tbody></table>',
      cells: ['Processo', 'Estado', 'Chrome', 'Em execução'],
    },
    {
      label: 'fragmento de linha clonado',
      table: '<tr><td>Processo</td><td>Em execução</td></tr>',
      cells: ['Processo', 'Em execução'],
    },
    {
      label: 'fragmento de células clonado',
      table: '<th>Estado</th><td>Pronto</td>',
      cells: ['Estado', 'Pronto'],
    },
    {
      label: 'fragmento tbody clonado',
      table: '<tbody><tr><td>Memória</td><td>Alocada</td></tr></tbody>',
      cells: ['Memória', 'Alocada'],
    },
    {
      label: 'tabela Markdown clonado por conteúdo web',
      table: '| Recurso | Estado |\n| --- | --- |\n| CPU | Ativa |',
      cells: ['Recurso', 'Estado', 'CPU', 'Ativa'],
    },
  ])('renderiza completamente conteúdo clonado por link: %s', ({ table, cells }) => {
    const { container } = render(
      <ApostilaContentRenderer
        content={`# Sistemas Operacionais\n\n- Escalonamento\n\n${table}\n\nMaterial complementar.`}
      />,
    );

    expect(container.querySelector('h1')?.textContent).toContain('Sistemas Operacionais');
    expect(container.querySelector('ul li')?.textContent).toContain('Escalonamento');
    const tableElement = container.querySelector('table');
    expect(tableElement).not.toBeNull();
    for (const cell of cells) {
      expect(tableElement?.textContent).toContain(cell);
    }
    expect(tableElement?.querySelectorAll('td, th').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Material complementar.');
  });

  it.each([
    {
      apostila: 'Fundamentos de Processamento de Imagens Digitais',
      content: '# Fundamentos de Processamento de Imagens Digitais\n\n## 12.3 Comparação direta\n\n<table><tbody><tr><th>Conceito</th><th>O que determina</th></tr><tr><td>Amostragem</td><td>Quantidade e posição dos pontos coletados</td></tr></tbody></table>',
      cells: ['Conceito', 'O que determina', 'Amostragem', 'Quantidade e posição dos pontos coletados'],
    },
    {
      apostila: 'NP2 Teoria dos Grafos: Conceitos, Representações e Algoritmos Clássicos',
      content: '# Teoria dos Grafos\n\n- Representações de grafos\n\n### 4.8 Matriz x lista de adjacência\n\n| Representação | Característica | Melhor uso |\n| --- | --- | --- |\n| Matriz de adjacência | Usa matriz n x n | Grafos densos |\n| Lista de adjacência | Armazena apenas vizinhos | Grafos esparsos |',
      cells: ['Representação', 'Característica', 'Melhor uso', 'Matriz de adjacência', 'Grafos densos'],
    },
    {
      apostila: 'Sistemas Operacionais: Da Estrutura ao Monitoramento de Performance',
      content: '# Sistemas Operacionais\n\n- Linha de comando\n\n### 2.4 Comparação entre CLI e GUI\n\n| Critério | CLI | GUI |\n| --- | --- | --- |\n| Forma de uso | Comandos digitados | Elementos visuais |\n| Automação | Excelente | Limitada |',
      cells: ['Critério', 'CLI', 'GUI', 'Forma de uso', 'Comandos digitados', 'Automação', 'Excelente', 'Limitada'],
    },
  ])('regressão: renderiza tabela de apostila real clonada por link — %s', ({ content, cells }) => {
    const { container } = render(<ApostilaContentRenderer content={content} />);

    expect(container.querySelector('h1')).not.toBeNull();
    expect(container.querySelector('table')).not.toBeNull();
    for (const cell of cells) {
      expect(container.querySelector('table')?.textContent).toContain(cell);
    }
  });

  it.each([
    { fragment: '<tr><td>A</td><td>B</td></tr>\n  <tr><td>C</td><td>D</td></tr>', rows: 2 },
    { fragment: '<th>A</th>\n  <td>B</td>\n<th>C</th> <td>D</td>', rows: 1 },
  ])('preserva linhas e células separadas por espaços em uma única tabela: $rows linhas', ({ fragment, rows }) => {
    const { container } = render(<ApostilaContentRenderer content={fragment} />);
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelectorAll('tr')).toHaveLength(rows);
    expect(Array.from(container.querySelectorAll('td, th'), cell => cell.textContent)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('recupera célula órfã sem emitir um falso aviso de perda', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const { container } = render(<ApostilaContentRenderer content={'Texto antes.\n\n<td>célula órfã</td>\n\nTexto depois.'} />);
      expect(container.querySelector('table td')?.textContent).toBe('célula órfã');
      expect(container.textContent).toContain('Texto antes.');
      expect(container.textContent).toContain('Texto depois.');
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('registra diagnóstico quando markup de TD incompleto não forma um bloco de tabela', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    render(
      <ApostilaContentRenderer
        content={'# Conteúdo clonado\n\nTexto antes.\n\n<td>célula sem fechamento\n\nTexto depois.'}
      />,
    );

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('markup de tabela'),
      expect.objectContaining({
        sourceCellCount: 1,
      }),
    );
    warn.mockRestore();
  });

  it('mostra um fallback legível quando uma tabela não possui células válidas', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(<ApostilaContentRenderer content={'<table><tbody></tbody></table>'} />);

    expect(container.textContent).toContain('Não foi possível formatar esta tabela.');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Tabela sem células'),
      expect.objectContaining({ sourceLength: expect.any(Number) }),
    );
    warn.mockRestore();
  });

  it('normaliza marcadores de lista numerada escapados vindos do conteúdo legado', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'1\\. Android — Plataforma\n\n- Tecnologia para dispositivos mobile'} />,
    );

    expect(container.textContent).toContain('Android — Plataforma');
    expect(container.textContent).not.toContain('1\\. Android');
  });

  it('normaliza títulos, listas e separadores escapados do conteúdo legado', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'\\# Teoria da Computação\n\n\\## Máquinas de estado\n\n\\- Autômatos finitos\n\n\\---'} />,
    );

    expect(container.querySelector('h1')?.textContent).toContain('Teoria da Computação');
    expect(container.querySelector('h2')?.textContent).toContain('Máquinas de estado');
    expect(container.textContent).toContain('Autômatos finitos');
    expect(container.textContent).not.toContain('\\#');
    expect(container.textContent).not.toContain('\\-');
  });

  it('preserva todos os itens de uma lista numerada curta', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'1. Android — Plataforma\n2. Android Runtime\n3. Aplicativos Android'} />,
    );

    const items = Array.from(container.querySelectorAll('ol li > span:last-child')).map((item) => item.textContent);
    expect(items).toEqual(['Android — Plataforma', 'Android Runtime', 'Aplicativos Android']);
  });
});

describe('segunda rodada — Aspectos Teóricos partes 3 e 4', () => {
  it('renderiza LaTeX em bloco com escapes e símbolos', () => {
    const { container } = render(<ApostilaContentRenderer content={'\\[ \\delta(S0,A)=S1 \\]\n\n\\[ \\Sigma \\subseteq \\Gamma \\]\n\n\\[ O(\\log n) \\]'} />);
    expect(container.querySelectorAll('.katex').length).toBe(3);
    expect(container.textContent).toContain('δ');
    expect(container.textContent).toContain('⊆');
    expect(container.textContent).not.toContain('\\delta');
  });

  it('comando LaTeX solto vira símbolo e aspas escapadas limpam', () => {
    const { container } = render(<ApostilaContentRenderer content={'Se \\Sigma \\subseteq \\Gamma e \\"S0\\" pertence: a \\in \\Sigma.'} />);
    expect(container.textContent).toContain('⊆');
    expect(container.textContent).toContain('∈');
    expect(container.textContent).toContain('"S0"');
    expect(container.textContent).not.toContain('\\"');
  });

  it('fórmula inline não some nem cola palavras', () => {
    const { container } = render(<ApostilaContentRenderer content={'o valor de$x$recebe o próprio valor de $x = x + 2$ somado.'} />);
    expect(container.querySelectorAll('.katex').length).toBe(2);
    expect(container.textContent).toContain('de x recebe');
  });

  it('cerca escapada vira bloco de código', () => {
    const { container } = render(<ApostilaContentRenderer content={'Antes.\n\n\\`\\`\\`text\nlinha um\n\\`\\`\\`\n\nDepois.'} />);
    expect(container.querySelector('pre')?.textContent).toContain('linha um');
    expect(container.textContent).not.toContain('```');
  });

  it('tabela de 2 colunas sem pipes nas pontas e sem separador', () => {
    const a = render(<ApostilaContentRenderer content={'Conceito | Definição\n--- | ---\nDecidível | Para'} />);
    expect(a.container.querySelector('table')?.textContent).toContain('Decidível');
    const b = render(<ApostilaContentRenderer content={'Conceito | Definição\nDecidível | Para sempre\nIndecidível | Não para'} />);
    expect(b.container.querySelector('table')?.textContent).toContain('Indecidível');
  });

  it('diagrama ASCII fica em pre, não tabela', () => {
    const { container } = render(<ApostilaContentRenderer content={'┌────────┐\n│  FITA  │\n└────────┘\n    ▼'} />);
    expect(container.querySelector('pre')?.textContent).toContain('FITA');
    expect(container.querySelector('table')).toBeNull();
  });

  it('quebras literais \\n viram estrutura', () => {
    const { container } = render(<ApostilaContentRenderer content={'Intro.\\n\\n| A | B |\\n|---|---|\\n| 1 | 2 |'} />);
    expect(container.querySelector('table')?.textContent).toContain('1');
  });
});
