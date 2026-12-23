import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';

const render = (content: string) => renderToStaticMarkup(<ApostilaContentRenderer content={content} />);

/**
 * Frente C (23/12/2026): lista aninhada achatava (trim apagava a
 * indentação) e lista numerada renumerava de 1 (start descartado).
 * Guardas: hierarquia, start markdown/HTML e não-regressão do plano.
 */
describe('listas aninhadas e start no renderizador', () => {
  it('subitens markdown ficam dentro do item pai (não achatam)', () => {
    const html = render(['- Pai um', '  - Filho A', '  - Filho B', '- Pai dois'].join('\n'));
    expect(html).toContain('data-list-depth="0"');
    expect(html).toContain('data-list-depth="1"');
    // Filho aparece depois do pai e antes do próximo item de cima,
    // dentro de uma <ul> aninhada (depth 1), não como irmão plano.
    const pai = html.indexOf('Pai um');
    const filho = html.indexOf('Filho A');
    const paiDois = html.indexOf('Pai dois');
    expect(pai).toBeLessThan(filho);
    expect(filho).toBeLessThan(paiDois);
    expect(html.slice(pai, filho)).toContain('data-list-depth="1"');
  });

  it('três níveis de aninhamento preservam a hierarquia', () => {
    const html = render(['- Nível 1', '  - Nível 2', '    - Nível 3'].join('\n'));
    expect(html).toContain('data-list-depth="2"');
    expect(html.indexOf('Nível 1')).toBeLessThan(html.indexOf('Nível 2'));
    expect(html.indexOf('Nível 2')).toBeLessThan(html.indexOf('Nível 3'));
  });

  it('lista numerada respeita o número inicial (start)', () => {
    const html = render(['3. Terceiro passo', '4. Quarto passo', '5. Quinto passo'].join('\n'));
    expect(html).toContain('start="3"');
    expect(html).toContain('>3<');
    expect(html).toContain('>4<');
    expect(html).toContain('>5<');
    expect(html).not.toContain('>1<');
  });

  it('lista numerada após parágrafo mantém o start dela', () => {
    const html = render(['1. Um', '2. Dois', '', 'Texto no meio.', '', '7. Sete', '8. Oito'].join('\n'));
    expect(html).toContain('start="1"');
    expect(html).toContain('start="7"');
    expect(html).toContain('>7<');
    expect(html).toContain('>8<');
  });

  it('sublista numerada dentro de item comum respeita o start', () => {
    const html = render(['- Etapas:', '  5. Quinta etapa', '  6. Sexta etapa', '- Fim'].join('\n'));
    expect(html).toContain('data-list-depth="1"');
    expect(html).toContain('start="5"');
    expect(html).toContain('>5<');
    expect(html).toContain('>6<');
  });

  it('HTML <ol start> não vira lista de bolinhas nem renumera de 1', () => {
    const html = render('<ol start="4"><li>Quarto</li><li>Quinto</li></ol>');
    expect(html).toContain('start="4"');
    expect(html).toContain('>4<');
    expect(html).toContain('>5<');
    expect(html).toContain('Quarto');
  });

  it('HTML aninhado preserva nível e numeração', () => {
    const html = render(
      '<ul><li>Pai<ul><li>Filho um</li><li>Filho dois</li></ul></li><li>Tio</li></ul>',
    );
    expect(html).toContain('data-list-depth="1"');
    expect(html.indexOf('Pai')).toBeLessThan(html.indexOf('Filho um'));
    expect(html.indexOf('Filho dois')).toBeLessThan(html.indexOf('Tio'));
  });

  it('lista plana comum continua igual (sem regressão)', () => {
    const html = render(['- Item um', '- Item dois', '- Item três'].join('\n'));
    expect(html).toContain('Item um');
    expect(html).toContain('Item dois');
    expect(html).toContain('Item três');
    expect(html).not.toContain('data-list-depth="1"');
  });

  it('numerada separada por linhas em branco continua a sequência', () => {
    const html = render(['1. Primeiro', '', '2. Segundo', '', '3. Terceiro'].join('\n'));
    expect(html).toContain('>1<');
    expect(html).toContain('>2<');
    expect(html).toContain('>3<');
  });
});
