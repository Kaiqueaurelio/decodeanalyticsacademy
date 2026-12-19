import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';
import { pickSimuladoQuestions } from '@/lib/simulado-local';

describe('** órfão exato da conferência', () => {
  it('remove ** de abertura sem fechamento em qualquer posição', () => {
    const content = [
      'A rede usa comutação e **endereços MAC.',
      'ASIC significa **Application-Specific Integrated Circuit.',
      'ARP significa **Address Resolution Protocol.',
      'Um **termo válido** continua em negrito e 2 ** 10 é potência.',
    ].join('\n\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const text = container.textContent || '';
    expect(text).not.toContain('**endereços');
    expect(text).not.toContain('**Application');
    expect(text).not.toContain('**Address');
    expect(text).toContain('endereços MAC.');
    expect(text).toContain('Application-Specific Integrated Circuit.');
    expect(container.querySelector('strong')?.textContent).toContain('termo válido');
    expect(text).toContain('2 10'); // potência renderiza como sobrescrito, sem ** cru
  });
});

describe('NP1 repetida após Resumo Final', () => {
  it('corta o recomeço com seções já vistas', () => {
    const content = [
      '# Redes de Computadores',
      '## Conceitos iniciais',
      'Texto dos conceitos iniciais da apostila de redes com conteúdo suficiente para leitura.',
      '## Resumo Final',
      'Fechamento da apostila.',
      '# 📘 APOSTILA NP1 — REDES DE COMPUTADORES',
      '## Conceitos iniciais',
      'Texto repetido que não deve aparecer de novo na rolagem do aluno.',
    ].join('\n\n');
    const { container } = render(<ApostilaContentRenderer content={content} />);
    const text = container.textContent || '';
    expect(text).toContain('Resumo Final');
    expect(text).not.toContain('APOSTILA NP1');
    expect(text).not.toContain('Texto repetido');
  });
});

describe('simulado local sem Edge/RPC nova', () => {
  it('monta 20 questões sem gabarito, priorizando apostilas lidas', () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({
      id: `ex-${i}`,
      question: `Pergunta ${i}?`,
      options: ['A) um', 'B) dois', 'C) três'],
      apostila_id: `ap-${i % 15}`,
      type: 'multiple_choice',
      question_type: null,
    }));
    rows.push({ id: 'essay', question: 'Disserte', options: [], apostila_id: 'ap-1', type: 'essay', question_type: null });
    const picked = pickSimuladoQuestions(rows, new Set(['ap-1', 'ap-2']), 20, () => 0.5);
    expect(picked).toHaveLength(20);
    expect(picked.every((q) => q.options.length >= 2)).toBe(true);
    expect(picked.some((q) => q.exerciseId === 'essay')).toBe(false);
    expect(JSON.stringify(picked)).not.toContain('correct_answer');
  });
});
