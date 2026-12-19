import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';

const render = (content: string) => renderToStaticMarkup(<ApostilaContentRenderer content={content} />);

describe('renderizador da apostila — casos reais', () => {
  it('fórmulas inline com delimitadores \\( \\) e \\[ \\] renderizam', () => {
    const html = render(String.raw`Some \(1+110\) e depois \[\delta(q_0,1)=(q_1,B,R)\] fim.`);
    expect(html).not.toContain(String.raw`\(`);
    expect(html).not.toContain(String.raw`\[`);
    expect(html).toContain('katex');
  });

  it('símbolos soltos δ ∈ Σ ≈ não somem', () => {
    const html = render('A função δ leva q ∈ Q, Σ é o alfabeto e n ≈ 10.');
    expect(html).toContain('δ');
    expect(html).toContain('∈');
    expect(html).toContain('Σ');
    expect(html).toContain('≈');
  });

  it('x=x+2 sem delimitador continua visível', () => {
    const html = render('A atribuição x=x+2 incrementa.');
    expect(html).toContain('x=x+2');
  });

  it('tabela markdown colada em lista renderiza como tabela', () => {
    const html = render(['- Transições:', '| Estado | Lê |', '|---|---|', '| q0 | 1 |'].join('\n'));
    expect(html).toContain('<table');
    expect(html).not.toContain('| Estado |');
  });

  it('tabela sem linha em branco antes e com célula vazia renderiza', () => {
    const html = render(['Resumo da máquina', '| Estado | |', '|---|---|', '| q0 | 1 |'].join('\n'));
    expect(html).toContain('<table');
    expect(html).not.toContain('-----');
  });

  it('cerca de código não aparece como texto', () => {
    const html = render(['Exemplo:', '```text', 'q0 1 -> q1', '```'].join('\n'));
    expect(html).not.toContain('```');
  });

  it('lista numerada separada por linhas em branco não repete o 1', () => {
    const html = render(['1. Primeiro', '', '2. Segundo', '', '3. Terceiro'].join('\n'));
    expect(html).toContain('>1<');
    expect(html).toContain('>2<');
    expect(html).toContain('>3<');
  });

  it('expoente 10^9 vira sobrescrito', () => {
    const html = render('São 10^9 operações.');
    expect(html).toContain('10<sup>9</sup>');
  });

  it('seção inteira dentro de cerca renderiza o markdown interno', () => {
    const html = render(['```markdown', '### Título interno', '', 'Texto **forte** da seção.', '```'].join('\n'));
    expect(html).toContain('Título interno');
    expect(html).not.toContain('###');
    expect(html).toContain('<strong>forte</strong>');
  });

  it('títulos numerados não repetem o 1 no sumário', () => {
    const html = render(['## 1. Introdução', 'Texto um.', '## 1. Desenvolvimento', 'Texto dois.', '## 1. Conclusão', 'Texto três.'].join('\n'));
    // sumário + títulos: o número 1 não pode aparecer como numeração de todos
    const ones = (html.match(/>1\s*</g) || []).length;
    expect(ones).toBeLessThanOrEqual(1);
    expect(html).toContain('2');
    expect(html).toContain('3');
  });
  it('math dentro de HTML e entidades de símbolos', () => {
    const html = render(String.raw`<p>Some \(1+110\) com &delta; &isin; &Sigma; &asymp; 10</p>`);
    expect(html).not.toContain(String.raw`\(`);
    expect(html).toContain('δ');
    expect(html).toContain('∈');
    expect(html).toContain('≈');
  });

  it('tabela indentada dentro de lista', () => {
    const html = render(['- Transições:', '  | Estado | Lê |', '  |---|---|', '  | q0 | 1 |'].join('\n'));
    expect(html).toContain('<table');
    expect(html).not.toContain('| Estado |');
  });

  it('tabela sem pipes nas pontas', () => {
    const html = render(['Estado | Lê | Escreve', '--- | --- | ---', 'q0 | 1 | B'].join('\n'));
    expect(html).toContain('<table');
  });

  it('cerca com til e cerca não fechada não vazam', () => {
    const a = render(['~~~text', 'q0 1 -> q1', '~~~'].join('\n'));
    expect(a).not.toContain('~~~');
    const b = render(['Exemplo:', '```text', 'q0 1 -> q1'].join('\n'));
    expect(b).not.toContain('```');
  });

  it('math e expoente em título e célula de tabela', () => {
    const html = render([String.raw`## Função \(\delta\) e 10^9`, '| Símbolo | Valor |', '|---|---|', String.raw`| \(\Sigma\) | 10^9 |`].join('\n'));
    expect(html).not.toContain(String.raw`\(`);
    expect(html).not.toContain('10^9');
  });

});
