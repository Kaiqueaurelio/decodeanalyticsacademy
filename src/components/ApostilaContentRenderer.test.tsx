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

describe('terceira rodada — casos exatos da tela', () => {
  it('bloco misto símbolo Unicode + LaTeX renderiza', () => {
    const { container } = render(<ApostilaContentRenderer content={'\\[ \\δ(S0,A)=S1 \\]\n\n\\[ Y=\\λ(S,X) \\]\n\n\\[ \\Σ \\⊆ \\\\Gamma \\]\n\n\\[ O(\\log n) \\]'} />);
    expect(container.querySelectorAll('.katex').length).toBe(4);
    expect(container.textContent).not.toContain('\\[');
    expect(container.textContent).not.toContain('\\δ');
  });
  it('inline \\S0\\ e "Σ" e ∈', () => {
    const { container } = render(<ApostilaContentRenderer content={'estado \\S0\\ e alfabeto "Σ", com a ∈ Σ.'} />);
    expect(container.textContent).toContain('S0');
    expect(container.textContent).not.toContain('\\S0');
    expect(container.textContent).toContain('∈');
  });
  it('fórmula que some: texto preservado com espaços', () => {
    const { container } = render(<ApostilaContentRenderer content={'o valor de $x$ recebe o próprio valor de $x = x + 2$ somado a 2.'} />);
    expect(container.textContent).toContain('o valor de');
    expect(container.textContent).not.toContain('derecebe');
    expect(container.textContent).not.toContain('desomado');
  });
  it('tabela dentro de item numerado e após título sem branco', () => {
    const a = render(<ApostilaContentRenderer content={'## Resumo\n| Conceito | Definição |\n| --- | --- |\n| Decidível | Para |'} />);
    expect(a.container.querySelector('table')).not.toBeNull();
    const b = render(<ApostilaContentRenderer content={'1. Tabela:\n   | A | B |\n   | --- | --- |\n   | 1 | 2 |'} />);
    expect(b.container.querySelector('table')).not.toBeNull();
  });
  it('diagrama fita ASCII não vira tabela', () => {
    const { container } = render(<ApostilaContentRenderer content={'| FITA | a | b |\n  ▼      ▼\n| q0 | X | Y |'} />);
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('pre')?.textContent).toContain('FITA');
  });
  it('checklist e célula ## e item não vira título', () => {
    const { container } = render(<ApostilaContentRenderer content={'- [ ] revisar VLANs;\n- [x] HTTPS;\n\na) TCP'} />);
    expect(container.textContent).toContain('VLANs');
    expect(container.textContent).not.toContain('[ ]');
    expect(container.querySelector('h1,h2,h3')).toBeNull();
  });
});

describe('terceira rodada — variantes tabela/fórmula', () => {
  it('separador com espaços e célula vazia', () => {
    const { container } = render(<ApostilaContentRenderer content={'| Conceito | Definição |\n|  ---  |  |\n| Decidível | Para |'} />);
    expect(container.querySelector('table')?.textContent).toContain('Decidível');
  });
  it('tabela com prefixo de lista', () => {
    const { container } = render(<ApostilaContentRenderer content={'- | A | B |\n- | --- | --- |\n- | 1 | 2 |'} />);
    expect(container.querySelector('table')?.textContent).toContain('1');
  });
  it('célula ## não vaza', () => {
    const { container } = render(<ApostilaContentRenderer content={'| ## Tema | Valor |\n| --- | --- |\n| Redes | 10 |'} />);
    expect(container.querySelector('table')?.textContent).toContain('Tema');
    expect(container.textContent).not.toContain('##');
  });
  it('fórmula inválida mostra texto, não some', () => {
    const { container } = render(<ApostilaContentRenderer content={'antes $\\frac{1}{$ depois e $x$ fim.'} />);
    expect(container.textContent).toContain('antes');
    expect(container.textContent).toContain('depois');
  });
});

describe('quarta rodada — causa raiz math/tabelas', () => {
  it('bloco math com delimitadores em linhas separadas e escapes duplicados', () => {
    const content = '\\\\[\n\n\\\\delta(S_0,A)=S_1\n\n\\\\]\n\n\\[\nY=\\lambda(S,X)\n\\]\n\n\\[ \\Sigma \\subseteq \\Gamma \\]\n\n\\[ O(\\log n) \\]\n\n\\[ S_T \\xrightarrow{X_T} S_{T+1} \\]\n\nestado \\(S_0\\) inicial.';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.querySelectorAll('.katex').length).toBe(6);
    expect(container.textContent).not.toContain('\\[');
    expect(container.textContent).not.toContain('\\δ');
    expect(container.textContent).not.toContain('\\delta');
  });
  it('math inline $x$ não some nem cola palavras', () => {
    const { container } = render(<ApostilaContentRenderer content={'o valor de $x$ recebe o próprio valor de $x$ somado a 2.\n\n$x = x + 2$\n\n- item com $x$ no meio da frase'} />);
    expect(container.querySelectorAll('.katex').length).toBe(4);
    expect(container.textContent).not.toContain('derecebe');
    expect(container.textContent).not.toContain('desomado');
    expect(container.textContent).toContain('recebe');
  });
  it('tabela com pipes duplicados nas pontas', () => {
    const content = '|| Conceito || Definição ||\n| | --------------------- | ------------------------------------------------------------ | | |\n|| Decidível || Para sempre ||\n|| Indecidível || Não para ||';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('Decidível');
    expect(table?.textContent).toContain('Indecidível');
    expect(table?.querySelectorAll('th').length).toBe(2);
    expect(container.textContent).not.toContain('---------------------');
  });
  it('tabela indentada dentro de lista (Redes)', () => {
    const content = '- Equipamentos:\n\n    | Equipamento | Camada |\n    | --- | --- |\n    | Hub | Física |\n    | Switch | Enlace |';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.querySelector('table')?.textContent).toContain('Switch');
  });
});

describe('quinta rodada — caminho HTML (editor rich text)', () => {
  it('tabela pipe dentro de <p> vira tabela de verdade', () => {
    const { container } = render(<ApostilaContentRenderer content={'<p>| | Conceito | Definição | | |</p><p>| | --- | --- | | |</p><p>| | Algoritmo | Coleção de instruções | | |</p>'} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('th').length).toBe(2);
    expect(table?.textContent).toContain('Algoritmo');
    expect(container.textContent).not.toContain('|');
  });
  it('tabela Redes com alinhamento -----: em HTML e em markdown', () => {
    const html = render(<ApostilaContentRenderer content={'<p>| Equipamento | Camada | Função Principal |<br>| :--- | -----: | --- |<br>| Hub | Física | Repete o sinal |<br>| Switch | Enlace | Encaminha quadros |</p>'} />);
    expect(html.container.querySelector('table')?.querySelectorAll('th').length).toBe(3);
    expect(html.container.querySelector('table')?.textContent).toContain('Switch');
    const md = render(<ApostilaContentRenderer content={'| Equipamento | Camada | Função Principal |\n| :--- | -----: | --- |\n| Hub | Física | Repete o sinal |'} />);
    expect(md.container.querySelector('table')?.querySelectorAll('th').length).toBe(3);
    expect(md.container.querySelector('table')?.textContent).toContain('Hub');
  });
  it('math dentro de code span / <code> renderiza sem chip nem barras', () => {
    const { container } = render(<ApostilaContentRenderer content={'estado `\\(S_0\\)` e `\\S0\\`, símbolos \\β\\ e \\Γ\\, html <code>\\S0\\</code> fim.'} />);
    expect(container.querySelectorAll('.katex').length).toBe(1);
    expect(container.textContent).toContain('β');
    expect(container.textContent).toContain('Γ');
    expect(container.textContent).not.toContain('\\');
    expect(container.querySelector('code')).toBeNull();
  });
  it('frase do x em HTML: fórmula aparece e não cola palavras', () => {
    const { container } = render(<ApostilaContentRenderer content={'<p>Essa expressão indica que o valor de $x$ recebe o próprio valor de $x$ somado a 2.</p><p>Por exemplo:</p><p>$x = x + 2$</p><p>o valor de<span>$x$</span>recebe de novo.</p>'} />);
    expect(container.querySelectorAll('.katex').length).toBe(4);
    expect(container.textContent).not.toContain('derecebe');
    expect(container.textContent).not.toContain('desomado');
    expect(container.textContent).toContain('de x recebe');
  });
  it('checklist com $$ solto em lista HTML não some itens', () => {
    const { container } = render(<ApostilaContentRenderer content={'<ul><li>$$ O que é uma rede de computadores</li><li>$$ Camadas do modelo OSI</li><li>$$ Protocolos TCP e UDP</li></ul>'} />);
    expect(container.textContent).toContain('O que é uma rede de computadores');
    expect(container.textContent).toContain('Camadas do modelo OSI');
    expect(container.textContent).toContain('Protocolos TCP e UDP');
    expect(container.textContent).not.toContain('$$');
    expect(container.querySelectorAll('.katex').length).toBe(0);
  });
  it('checklist $$ em markdown também preserva itens', () => {
    const { container } = render(<ApostilaContentRenderer content={'- $$ O que é uma rede\n- $$ Camadas OSI\n- $$ Protocolos'} />);
    expect(container.textContent).toContain('O que é uma rede');
    expect(container.textContent).toContain('Camadas OSI');
    expect(container.textContent).toContain('Protocolos');
    expect(container.textContent).not.toContain('$$');
  });
  it('diagrama da fita em HTML vira pre, não tabela torta', () => {
    const { container } = render(<ApostilaContentRenderer content={'<p>│ FITA │ a │ b │</p><p>▼ ▼ ▼</p><p>CABEÇA DE LEITURA</p>'} />);
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('pre')?.textContent).toContain('FITA');
    expect(container.querySelector('pre')?.textContent).toContain('CABEÇA DE LEITURA');
    expect(container.textContent).not.toContain('<p>');
  });
  it('fita disfarçada de tabela (separadora + linha de setas) vira pre', () => {
    const { container } = render(<ApostilaContentRenderer content={'| FITA | a | b |\n| --- | --- | --- |\n| ▼ | ▼ |  |\nCABEÇA DE LEITURA'} />);
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('pre')?.textContent).toContain('FITA');
  });
});

describe('sexta rodada — resíduos Aspectos Teóricos e Redes', () => {
  it('tabela Parte 4: spans nas células, colunas vazias e termo fora dos pipes', () => {
    const content = [
      '<p>| <span style="color:#fff"></span> | <span>CONCEITO</span> | <span></span> | <span>DEFINIÇÃO APRESENTADA</span> | <span></span> | <span></span> |</p>',
      '<p>| <span></span> | <span>---------------------</span> | <span>------------------------------------------------------------</span> | <span></span> | <span></span> | <span></span> |</p>',
      '<p>Algoritmo</p>',
      '<p>| <span></span> | <span>Coleção de instruções</span> | <span></span> | <span></span> | <span></span> | <span></span> |</p>',
      '<p>Modelo intuitivo</p>',
      '<p>| | Modelo relacionado aos procedimentos de cálculo | | | | |</p>',
      '<p>Máquina de Turing</p>',
      '<p>| Máquina utilizada para realizar cálculos/procedimentos | | |</p>',
      '<p>FITA | LOCAL ONDE OS SÍMBOLOS DA ENTRADA SÃO REPRESENTADOS</p>',
      '<p>Estado inicial | Estado indicado por uma seta</p>',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('th').length).toBe(2);
    expect(table?.textContent).toContain('CONCEITO');
    expect(table?.textContent).toContain('Algoritmo');
    expect(table?.textContent).toContain('Coleção de instruções');
    expect(table?.textContent).toContain('Modelo intuitivo');
    expect(table?.textContent).toContain('Máquina de Turing');
    expect(table?.textContent).toContain('FITA');
    expect(table?.textContent).toContain('Estado inicial');
    expect(container.textContent).not.toContain('---------------------');
    expect(container.textContent).not.toContain('|');
  });

  it('tabela em div aninhado com <br> separando linhas e spans', () => {
    const content = '<div><div><p>| <span>CARACTERÍSTICA</span> | <span>PROBLEMA DECIDÍVEL</span> | <span>PROBLEMA INDECIDÍVEL</span> |<br>| <span>-------------------------------------------</span> | <span>------------------------------------</span> | <span>-----------</span> |<br>| <span>Para sempre</span> | <span>Sim</span> | <span>Não necessariamente</span> |<br>| Resposta | Sempre existe | Pode não existir |</p></div></div>';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('th').length).toBe(3);
    expect(table?.textContent).toContain('PROBLEMA DECIDÍVEL');
    expect(table?.textContent).toContain('Para sempre');
    expect(table?.textContent).toContain('Pode não existir');
    expect(container.textContent).not.toContain('-------------------------------------------');
    expect(container.textContent).not.toContain('|');
  });

  it('chip inline com pontuação/espaço/span não vaza barra nem chip', () => {
    const content = String.raw`Estado atual: <code>\S0\.</code> Símbolo lido: ` + '`\\A\\,`' + String.raw` próximo <code> \(S_1\). </code> saída <code><span>\Y\</span>;</code> e <code> \β\ </code> fim.`;
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('S0.');
    expect(container.textContent).toContain('A,');
    expect(container.textContent).toContain('Y;');
    expect(container.textContent).toContain('β');
    expect(container.textContent).not.toContain('\\');
    expect(container.querySelector('code')).toBeNull();
  });

  it('fita box-drawing em cerca e em <pre> vira diagrama limpo, sem cabeçalho de código', () => {
    const fenced = render(<ApostilaContentRenderer content={'```text\n┌───┬───┬───┬───┐\n│ 1 │ 0 │ 1 │ β │\n└───┴───┴───┴───┘\n        ▲\n  CABEÇA DE LEITURA\n```'} />);
    expect(fenced.container.querySelector('pre')?.textContent).toContain('CABEÇA DE LEITURA');
    expect(fenced.container.querySelector('pre')?.textContent).toContain('│ 1 │ 0 │ 1 │ β │');
    expect(fenced.container.querySelector('table')).toBeNull();
    expect(fenced.container.textContent).not.toContain('Copiar código');
    const html = render(<ApostilaContentRenderer content={'<pre>┌───┬───┐\n│ 1 │ 0 │\n└───┴───┘\n    ▲ CABEÇA DE LEITURA</pre>'} />);
    expect(html.container.querySelector('pre')?.textContent).toContain('CABEÇA DE LEITURA');
    expect(html.container.textContent).not.toContain('Copiar código');
  });

  it('checklist Redes: * solto em linha própria antes de cada item', () => {
    const { container } = render(<ApostilaContentRenderer content={'*\nO que é uma rede de computadores;\n*\nCamadas do modelo OSI;\n*\nProtocolos TCP e UDP;'} />);
    expect(container.textContent).toContain('O que é uma rede de computadores');
    expect(container.textContent).toContain('Camadas do modelo OSI');
    expect(container.textContent).toContain('Protocolos TCP e UDP');
    expect(container.textContent).not.toContain('*');
    expect(container.querySelectorAll('li').length).toBe(3);
  });

  it('Redes 2ª metade: tabela ARP em headings e itens * em heading/lista', () => {
    const content = [
      '## | Campo | Valor |',
      '## | --- | --- |',
      '## | IP | 192.168.0.1 |',
      '## | MAC | AA:BB:CC |',
      '',
      '## * VLANs;',
      '- * NAT;',
      '### * HTTPS;',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('192.168.0.1');
    expect(table?.textContent).toContain('AA:BB:CC');
    expect(container.textContent).toContain('VLANs;');
    expect(container.textContent).toContain('NAT;');
    expect(container.textContent).toContain('HTTPS;');
    expect(container.textContent).not.toContain('*');
    expect(container.textContent).not.toContain('|');
    expect(container.querySelector('h1,h2,h3')).toBeNull();
  });
});

describe('sexta rodada — não regredir o que já funcionava', () => {
  it('tabela normal preserva célula vazia legítima e chip de código de verdade', () => {
    const { container } = render(<ApostilaContentRenderer content={'| Conceito | Definição |\n| --- | --- |\n| Decidível |  |\n| Indecidível | Não para |\n\nUse `console.log()` e `return;` no código.'} />);
    const table = container.querySelector('table');
    expect(table?.querySelectorAll('th').length).toBe(2);
    expect(table?.textContent).toContain('Indecidível');
    expect(container.querySelectorAll('code').length).toBe(2);
    expect(container.textContent).toContain('console.log()');
  });
});

describe('estrutura do leitor — hierarquia, índice e destaques', () => {
  it('Resumo e Glossário ganham seção visual própria até o próximo título', () => {
    const content = [
      '## 1. Introdução', 'Texto da introdução.',
      '## 🧠 Resumo da aula', 'O ponto central é a transição.', '- Revisar estados;',
      '## Glossário', '| Termo | Significado |', '| --- | --- |', '| Estado | Configuração atual |',
      '## Referências', 'Material complementar.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const resumo = container.querySelector('[data-section-kind="resumo"]');
    const glossario = container.querySelector('[data-section-kind="glossario"]');
    expect(resumo?.textContent).toContain('Resumo da aula');
    expect(resumo?.textContent).toContain('O ponto central');
    expect(resumo?.textContent).not.toContain('Referências');
    expect(glossario?.querySelector('table')?.textContent).toContain('Estado');
    expect(glossario?.textContent).not.toContain('Material complementar');
    expect(container.textContent).toContain('Material complementar');
  });

  it('hierarquia de títulos com numeração consistente e nível marcado', () => {
    const { container } = render(<ApostilaContentRenderer content={'## 1. Seção um\nTexto.\n### 1. Subseção\nTexto.\n## 1. Seção dois\nTexto.'} />);
    const h2s = container.querySelectorAll('h2[data-heading-level="2"]');
    const h3 = container.querySelector('h3[data-heading-level="3"]');
    expect(h2s.length).toBe(2);
    expect(h2s[0].textContent).toContain('1');
    expect(h2s[0].textContent).toContain('Seção um');
    expect(h3?.textContent).toContain('1.1');
    expect(h2s[1].textContent).toContain('2');
    expect(h2s[1].textContent).toContain('Seção dois');
  });

  it('tabela rola contida em moldura limpa, sem glass', () => {
    const { container } = render(<ApostilaContentRenderer content={'| A | B |\n| --- | --- |\n| 1 | 2 |'} />);
    const wrap = container.querySelector('[data-apostila-table-source="markdown"]');
    expect(wrap?.className).toContain('overflow-x-auto');
    expect(wrap?.className).toContain('max-w-full');
    expect(wrap?.className).not.toContain('backdrop-blur');
    expect(wrap?.className).not.toContain('shadow-xl');
  });
});

describe('sétima rodada — resíduos exatos da tela', () => {
  it('separadora no meio da tabela é descartada e cabeçalho real preservado', () => {
    const content = [
      '| | CONCEITO | | DEFINIÇÃO APRESENTADA | | |',
      '| | Algoritmo | | Coleção de instruções | | |',
      '| | --------------------- | ------------------------------------------------------------ | | |',
      '| | Modelo intuitivo | | Procedimentos de cálculo | | |',
      '| | Máquina de Turing | | Realiza cálculos | | |',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect([...table!.querySelectorAll('th')].map((n) => n.textContent)).toEqual(['CONCEITO', 'DEFINIÇÃO APRESENTADA']);
    expect(table?.textContent).toContain('Algoritmo');
    expect(table?.textContent).toContain('Máquina de Turing');
    expect(container.textContent).not.toContain('---------------------');
    expect(container.querySelectorAll('table').length).toBe(1);
  });

  it('sem cabeçalho não promove primeira linha de dados', () => {
    const content = [
      '| Algoritmo | Coleção de instruções para resolver um problema |',
      '| | --------------------- | ------------------------------------------------------------ | | |',
      '| Modelo intuitivo | Procedimentos de cálculo |',
      '| Máquina de Turing | Realiza cálculos |',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll('th').length).toBe(0);
    expect([...table!.querySelectorAll('td')].map((n) => n.textContent)).toContain('Algoritmo');
    expect(container.textContent).not.toContain('---------------------');
  });

  it('separadora dentro de tabela HTML é descartada', () => {
    const content = '<table><tbody><tr><td>Conceito</td><td>Definição</td></tr><tr><td>| | --------------------- |</td><td>------------------------------------------------------------ | | |</td></tr><tr><td>Algoritmo</td><td>Coleção de instruções</td></tr></tbody></table>';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.querySelector('table')?.textContent).toContain('Algoritmo');
    expect(container.textContent).not.toContain('---------------------');
  });

  it('chip barra+conteúdo curto+barra em texto puro e em célula', () => {
    const content = 'Estado atual: \\\\S0\\\\. Saída \\Y = λ(S,X)\\ e leitura \\A/P\\ com \\S0/0\\.\n\n| Transição | Leitura |\n| --- | --- |\n| \\Y = λ(S,X)\\ | \\A/P\\ |';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('S0');
    expect(container.textContent).toContain('Y = λ(S,X)');
    expect(container.textContent).toContain('A/P');
    expect(container.textContent).toContain('S0/0');
    expect(container.textContent).not.toContain('\\');
  });

  it('diagrama de estados ASCII com caixas +---+ e setas vira pre limpo', () => {
    const fenced = render(<ApostilaContentRenderer content={'```text\n+----+      +----+\n| q0 |----->| q1 |\n+----+      +----+\n   |           ^\n   +-----------+\n```'} />);
    expect(fenced.container.querySelector('pre')?.textContent).toContain('q0');
    expect(fenced.container.textContent).not.toContain('Copiar código');
    const plain = render(<ApostilaContentRenderer content={'┌────┐      ┌────┐\n│ q0 │─────>│ q1 │\n└────┘      └────┘'} />);
    expect(plain.container.querySelector('pre')?.textContent).toContain('q1');
    expect(plain.container.querySelector('table')).toBeNull();
    expect(plain.container.textContent).not.toContain('Copiar código');
  });

  it('Redes: checklist * solto em <p> e item * X; como texto/heading', () => {
    const content = [
      '<p>*</p>', '<p>O que é uma rede de computadores;</p>',
      '<p>*</p>', '<p>Camadas do modelo OSI;</p>',
      '<p>* VLANs;</p>', '<p>* NAT;</p>', '##* HTTPS;', '*TCP;',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('O que é uma rede de computadores');
    expect(container.textContent).toContain('VLANs;');
    expect(container.textContent).toContain('HTTPS;');
    expect(container.textContent).toContain('TCP;');
    expect(container.textContent).not.toContain('*');
    expect(container.querySelector('h1,h2,h3')).toBeNull();
  });

  it('Redes 2ª metade: cada linha da tabela ARP é heading separado com brancos', () => {
    const content = [
      '## | Campo | Valor |', '',
      '## | IP | 192.168.0.1 |', '',
      '## | MAC | AA:BB:CC |', '',
      '## | Interface | eth0 |',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('192.168.0.1');
    expect(table?.textContent).toContain('eth0');
    expect(container.textContent).not.toContain('|');
    expect(container.querySelector('h1,h2,h3')).toBeNull();
  });
});

describe('oitava rodada — polimento final', () => {
  it('chip letra única/símbolo limpa em texto, strong, code duplicado, título e lista', () => {
    const content = [
      '## Transição com \\A\\ e \\T\\',
      '',
      'Símbolo lido: \\A\\. Saída \\Y\\, entrada \\X\\, estado \\S\\, branco \\β\\, delta \\Δ\\, gama \\Γ\\.',
      '',
      'Forte <strong>\\A\\</strong>, span <span>\\β\\</span>, code <code>\\\\Y\\\\</code> e crase `\\\\X\\\\` fim.',
      '',
      '- item com \\S\\ e \\Δ\\',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('A');
    expect(container.textContent).toContain('β');
    expect(container.textContent).toContain('Γ');
    expect(container.textContent).not.toContain('\\');
  });

  it('chip em célula de tabela HTML limpa igual à célula markdown', () => {
    const content = '<table><tbody><tr><td>\\Y = λ(S,X)\\</td><td>\\A/P\\</td><td>\\S0/0\\</td></tr><tr><td>\\A\\</td><td>\\β\\</td><td>ok</td></tr></tbody></table>';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const cells = [...container.querySelectorAll('td')].map((n) => n.textContent);
    expect(cells).toContain('Y = λ(S,X)');
    expect(cells).toContain('A/P');
    expect(cells).toContain('S0/0');
    expect(container.textContent).not.toContain('\\');
  });

  it('Redes: checklist * solto em variantes HTML vira lista sem *', () => {
    const variants = [
      '<p>*<br>O que é uma rede de computadores;</p>\n<p>*<br>Camadas do modelo OSI;</p>',
      '<ul><li>*</li><li>O que é uma rede de computadores;</li><li>*</li><li>Camadas do modelo OSI;</li></ul>',
      '<p><strong>*</strong></p>\n<p>O que é uma rede de computadores;</p>\n<p><strong>*</strong></p>\n<p>Camadas do modelo OSI;</p>',
      '*\n\n## O que é uma rede de computadores;\n\n*\n\n## Camadas do modelo OSI;',
      '<p>*<br>O que é uma rede de computadores;<br>*<br>Camadas do modelo OSI;</p>',
      '<p><span>*</span> O que é uma rede de computadores;</p>\n<p><span>*</span> Camadas do modelo OSI;</p>',
    ];
    for (const content of variants) {
      const { container } = render(<ApostilaContentRenderer content={content} />);
      expect(container.textContent).toContain('O que é uma rede de computadores');
      expect(container.textContent).toContain('Camadas do modelo OSI');
      expect(container.textContent).not.toContain('*');
    }
  });

  it('Redes: metadados com * colado após dois-pontos não vazam', () => {
    const content = [
      'Disciplina:* Redes de Computadores',
      '',
      'Tema:* Roteamento',
      '',
      'Formato:* Markdown',
      '',
      'O CSMA é Carrier Sense * Multiple Access * com detecção.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('Disciplina: Redes de Computadores');
    expect(container.textContent).toContain('Tema: Roteamento');
    expect(container.textContent).toContain('Formato: Markdown');
    expect(container.textContent).toContain('Carrier Sense Multiple Access');
    expect(container.textContent).not.toContain('*');
  });

  it('heading que é frase completa terminada em ponto vira parágrafo', () => {
    const content = [
      '## Colisões',
      '',
      '## Depois tentam transmitir novamente.',
      '',
      '<h2>A comunicação continua normalmente.</h2>',
      '',
      '## 1. Introdução.',
      '',
      'Texto final.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const headings = [...container.querySelectorAll('h1,h2,h3,h4')].map((n) => n.textContent);
    expect(headings.join(' ')).toContain('Colisões');
    expect(headings.join(' ')).not.toContain('Depois tentam');
    expect(headings.join(' ')).not.toContain('comunicação continua');
    expect(container.textContent).toContain('Depois tentam transmitir novamente.');
    expect(container.textContent).toContain('A comunicação continua normalmente.');
  });

  it('diagrama ASCII de estados sem caixa vira pre limpo sem cabeçalho de código', () => {
    const content = '(q0) --a--> (q1) --b--> (q2)\n(q1) --a--> (q1)\n(q2) --b--> (q0)';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const pre = container.querySelector('pre');
    expect(pre?.textContent).toContain('q0');
    expect(pre?.className).toContain('overflow-x-auto');
    expect(container.textContent).not.toContain('Copiar código');
    expect(container.textContent).not.toContain('Código ·');
  });
});

describe('nona rodada — resíduos, acentos, duplicação', () => {
  it('chip com caracteres exóticos, zero-width e tags no meio limpa', () => {
    const content = [
      'Símbolo lido: ＼A＼. Saída ∖Y∖, entrada \\<span>X</span>\\, branco <span>\\</span>β<span>\\</span>.',
      '',
      'Delta \\​Δ\\ e gama ＼Γ＼ fim.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('Símbolo lido: A.');
    expect(container.textContent).toContain('β');
    expect(container.textContent).not.toContain('\\');
    expect(container.textContent).not.toContain('＼');
    expect(container.textContent).not.toContain('∖');
  });

  it('asterisco exótico, em tag e metadado com rótulo em tag não vazam', () => {
    const content = [
      '<p><strong>Disciplina:</strong>* Redes de Computadores</p>',
      '',
      '<p>Tema:∗ Roteamento e Formato:＊ Markdown</p>',
      '',
      'Vértices <em>*</em>, também chamados de nós. N <span>*</span> representa a ordem.',
      '',
      '<p>*</p>',
      '<p>O que é uma rede de computadores;</p>',
      '<p>*</p>',
      '<p>Camadas do modelo OSI;</p>',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('Disciplina: Redes de Computadores');
    expect(container.textContent).toContain('Tema: Roteamento');
    expect(container.textContent).toContain('Vértices, também chamados de nós');
    expect(container.textContent).toContain('O que é uma rede de computadores');
    expect(container.textContent).not.toContain('*');
    expect(container.textContent).not.toContain('∗');
    expect(container.textContent).not.toContain('＊');
  });

  it('frase curta terminada em ponto não vira título gigante', () => {
    const content = '## Redes\n\n## Camada Core.\n\n## A transmissão ocorre.\n\nTexto.';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const headings = [...container.querySelectorAll('h1,h2,h3,h4')].map((n) => n.textContent);
    expect(headings.join(' ')).toContain('Redes');
    expect(headings.join(' ')).not.toContain('Camada Core');
    expect(headings.join(' ')).not.toContain('transmissão ocorre');
    expect(container.textContent).toContain('Camada Core.');
  });

  it('acentos conhecidos corrigem na exibição e placeholder some limpo', () => {
    const content = [
      '## INTRODUCAO A ARQUITETURA',
      '',
      'Da Comutacao ao Roteamento, com precisao e aproximacao. Ver REFERENCIAS.',
      '',
      'O professor [nome a confirmar] apresentou o tema.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('INTRODUÇÃO');
    expect(container.textContent).toContain('Comutação');
    expect(container.textContent).toContain('precisão');
    expect(container.textContent).toContain('aproximação');
    expect(container.textContent).toContain('REFERÊNCIAS');
    expect(container.textContent).toContain('O professor apresentou o tema.');
    expect(container.textContent).not.toContain('nome a confirmar');
  });

  it('seção substancial repetida aparece uma vez só na rolagem', () => {
    const section = [
      '## Roteamento',
      '',
      'O roteamento é o processo de escolher o melhor caminho para os pacotes atravessarem a rede até o destino final, usando tabelas e protocolos de roteamento dinâmico.',
      '',
      '## Encerramento',
      '',
      'Fim do conteúdo principal desta apostila de redes de computadores.',
    ].join('\n');
    const content = `${section}\n\n${section}`;
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const occurrences = (container.textContent?.match(/processo de escolher o melhor caminho/g) || []).length;
    expect(occurrences).toBe(1);
    const headings = [...container.querySelectorAll('h1,h2,h3,h4')].map((n) => n.textContent);
    expect(headings.filter((h) => h?.includes('Roteamento')).length).toBe(1);
  });

  it('documento markdown longo dentro de cerca renderiza, não fica código cru', () => {
    const prose = Array.from({ length: 30 }, (_, i) => `Parágrafo de estudo número ${i + 1} explicando o autômato finito e suas transições com calma.`).join('\n\n');
    const content = '```\n### 1. O que é um Autômato Finito?\n\n' + prose + '\n```';
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).toContain('O que é um Autômato Finito?');
    expect(container.textContent).not.toContain('###');
    expect(container.querySelector('pre')).toBeNull();
  });

  it('normalização sistêmica: * cru, shortcode, \\right\\ e $AA$', () => {
    const content = [
      '[et_pb_section admin_label="x"]',
      'Disciplina:* Redes de Computadores *',
      '',
      '- Item do glossário *: definição importante *',
      '- Genótipo $AA$ e intervalo \\left\\[0,1\\right\\] e símbolo \\T\\.',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const text = container.textContent || '';
    expect(text).not.toContain('et_pb');
    expect(text).not.toContain('Disciplina:*');
    expect(text).not.toContain('glossário *:');
    expect(text).not.toContain('\\right');
    expect(text).not.toContain('\\T\\');
    expect(text).not.toContain('$AA$');
    expect(text).toContain('AA');
  });

  it('pós-varredura: ** partido por span, chip com espaços e lixo de importação', () => {
    const content = [
      '<p><span style="color:red">**</span>Termo importante<span>**</span> e <span>*</span><span>*</span>outro</p>',
      '<p>Estado \\<span>T</span>\\ e símbolo \\ A \\ e seta \\rightarrow e \\text{base} \\times 2</p>',
      '<p>%%writefile aula.py</p>',
      '<p>convert_to_text(arquivo) JSON-RENDER Comece a escrever aqui</p>',
      '<p>FunÃ§Ã£o principal do sistema</p>',
    ].join('\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const text = container.textContent || '';
    expect(text).not.toContain('**');
    expect(text).not.toContain('\\\\T');
    expect(text).toContain('Termo importante');
    expect(text).toContain('→');
    expect(text).toContain('base');
    expect(text).not.toContain('writefile');
    expect(text).not.toContain('JSON-RENDER');
    expect(text).not.toContain('Comece a escrever');
    expect(text).toContain('Função');
  });
});
