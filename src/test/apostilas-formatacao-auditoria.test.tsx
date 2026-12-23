import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';

/**
 * Auditoria de formatação das apostilas (23/12/2026): defeitos reproduzidos
 * no renderizador e no conteúdo versionado, corrigidos sem tirar conteúdo.
 */
describe('auditoria de formatação das apostilas', () => {
  it('glossário sem linha em branco vira um parágrafo por termo', () => {
    const { container } = render(
      <ApostilaContentRenderer
        content={'## Glossário\n\n**Velocidade média** — razão entre deslocamento e tempo.\n**Energia cinética** — energia do movimento.\n**Lei de Ohm** — relação entre tensão e corrente.'}
      />,
    );
    const paragraphs = [...container.querySelectorAll('section div.mb-4')].map((p) => p.textContent);
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[0]).toContain('Velocidade média');
    expect(paragraphs[2]).toContain('Lei de Ohm');
  });

  it('Algoritmo A* em negrito não vaza asterisco cru', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'**Algoritmo A*** — busca que ordena nós pela soma do custo.'} />,
    );
    expect(container.querySelector('strong')?.textContent).toBe('Algoritmo A*');
    expect(container.textContent).not.toContain('**');
  });

  it('vídeo inline não engole o texto da linha', () => {
    const { container } = render(
      <ApostilaContentRenderer
        content={'Veja <iframe src="https://www.youtube.com/embed/abc"></iframe> aqui para revisar.'}
      />,
    );
    expect(container.textContent).toContain('Veja');
    expect(container.textContent).toContain('aqui para revisar.');
    expect(container.querySelector('iframe')).not.toBeNull();
  });

  it('autolink e e-mail entre <> viram link, não somem', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Veja <https://exemplo.com/pagina> e <aluno@exemplo.com> para dúvidas.'} />,
    );
    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://exemplo.com/pagina');
    expect(hrefs).toContain('mailto:aluno@exemplo.com');
  });

  it('desigualdade colada não come o meio da frase', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Se x<y e y>z, então x é o menor.'} />,
    );
    expect(container.textContent).toContain('x<y e y>z');
  });

  it('célula de tabela HTML renderiza markdown, math e link', () => {
    const { container } = render(
      <ApostilaContentRenderer
        content={'<table><tr><td>**TCP**</td><td>usa $x^2$ e [link](https://exemplo.com)</td></tr></table>'}
      />,
    );
    expect(container.querySelector('td strong')?.textContent).toBe('TCP');
    expect(container.textContent).not.toContain('**TCP**');
    expect(container.textContent).not.toContain('[link]');
    expect(container.querySelector('td a')?.getAttribute('href')).toBe('https://exemplo.com');
  });

  it('link com título e parêntese na URL não quebra', () => {
    const { container } = render(
      <ApostilaContentRenderer
        content={'Leia [o artigo](https://exemplo.com/TCP_(protocolo) "título") depois.'}
      />,
    );
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://exemplo.com/TCP_(protocolo)');
    expect(container.textContent).not.toContain('título")');
  });

  it('URL solta vira link clicável', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Material em https://exemplo.com/apostila para baixar.'} />,
    );
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://exemplo.com/apostila');
  });

  it('__negrito__ e _itálico_ renderizam; nome_da_variavel fica intacto', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Isso é __importante__ e _leve_, mas nome_da_variavel é código.'} />,
    );
    expect(container.querySelector('strong')?.textContent).toBe('importante');
    expect(container.querySelector('em')?.textContent).toBe('leve');
    expect(container.textContent).toContain('nome_da_variavel');
  });

  it('caminho Windows mantém as barras', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'O arquivo fica em C:\\Users\\aluno\\doc.txt no computador.'} />,
    );
    expect(container.textContent).toContain('C:\\Users\\aluno\\doc.txt');
  });

  it('LaTeX solto frac/textbf vira texto formatado', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'A fração \\frac{1}{2} e o \\textbf{termo} aparecem.'} />,
    );
    expect(container.textContent).toContain('1/2');
    expect(container.querySelector('strong')?.textContent).toBe('termo');
    expect(container.textContent).not.toContain('\\frac');
  });

  it('heading fechado e setext não vazam marcação', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'## Título fechado ##\n\nTexto.\n\nTítulo setext\n===\n\nMais texto.'} />,
    );
    expect(container.textContent).not.toContain('##');
    expect(container.textContent).not.toContain('===');
    expect(container.textContent).toContain('Título fechado');
    expect(container.textContent).toContain('Título setext');
  });

  it('tabela de duas linhas com pipes nas bordas vira tabela', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'| Nome | Valor |\n| Ana | 10 |'} />,
    );
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.textContent).toContain('Ana');
  });

  it('continuação indentada fica dentro do item da lista', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'- Item longo\n  na linha seguinte\n- Outro item'} />,
    );
    const items = [...container.querySelectorAll('li')].map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('na linha seguinte');
  });

  it('matriz LaTeX em $$ não vira chip de erro', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'$$\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}$$'} />,
    );
    expect(container.textContent).not.toContain('bmatrix');
    expect(container.querySelector('.katex')).not.toBeNull();
  });
});
