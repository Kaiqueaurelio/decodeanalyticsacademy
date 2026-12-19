import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';
import { resolveBookFileUrl } from '@/modules/playbooks/api';

describe('prova concreta 19/12 — falhos restantes', () => {
  it('HTML salvo numa linha só: ** órfão não aparece e NP1 após Resumo Final é cortada, glossário fica', () => {
    const html =
      '<h2>Comutação</h2><p>Quadros usam e **endereços MAC.</p>' +
      '<p>ASIC significa **Application-Specific Integrated Circuit.</p>' +
      '<p>ARP significa **Address Resolution Protocol.</p>' +
      '<h2>Resumo Final</h2><p>Conceitos centrais de redes.</p>' +
      '<h2>📘 APOSTILA NP1 — REDES DE COMPUTADORES</h2>' +
      '<h2>Comutação</h2><p>Quadros usam e **endereços MAC de novo.</p>' +
      '<h2>Glossário essencial</h2><p>MAC: endereço físico.</p>';
    const { container } = render(<ApostilaContentRenderer content={html} />);
    const text = container.textContent || '';
    expect(text).not.toContain('**');
    expect(text).toContain('endereços MAC');
    expect(text).not.toContain('APOSTILA NP1');
    expect(text).not.toContain('de novo');
    expect(text).toContain('Glossário essencial');
    expect(text).toContain('endereço físico');
  });

  it('potência em código não é limpa pela barreira final', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Exemplo:\n\n```python\nx = 2 ** 10\n```\n\nE **negrito** válido.'} />,
    );
    expect(container.textContent).toContain('2 ** 10');
    expect(container.textContent).toContain('negrito');
    expect(container.textContent).not.toContain('**negrito**');
  });

  it('livro do projeto antigo tenta o mesmo caminho no projeto atual', () => {
    expect(
      resolveBookFileUrl('https://gynguskgysompgcajunc.supabase.co/storage/v1/object/public/books/ia.pdf'),
    ).toBe('https://wxkkpjpqyrygglbuogsd.supabase.co/storage/v1/object/public/books/ia.pdf');
    expect(resolveBookFileUrl('')).toBe('');
    expect(resolveBookFileUrl(null)).toBe('');
  });
});
