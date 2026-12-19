import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';
import { fixKnownAccents, isSubstantialDuplicateContent } from '@/lib/content-formatting';

const source = (path: string) => readFileSync(path, 'utf8');

describe('rodada final 19/12', () => {
  it('simulado lê gabarito de exercise_answers e cliente monta sem gabarito', () => {
    const fn = source('supabase/functions/generate-weekly-simulado/index.ts');
    expect(fn).toContain('from("exercise_answers")');
    expect(fn).not.toContain('type, correct_answer, explanation, apostilas!inner');
    const page = source('src/pages/SimuladoPage.tsx');
    expect(page).toContain(".select('id, question, options, apostila_id, type, question_type')");
    expect(page).toContain("supabase.rpc('check_exercise_answer'");
    const migration = source('supabase/migrations/20261219120000_simulado_rpc_e_fracao_rolada.sql');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.create_weekly_simulado');
    expect(migration).toContain('scroll_fraction');
  });

  it('sync virou Atualizar dados honesto, sem servidor MCP', () => {
    const btn = source('src/components/dashboard/McpSyncButton.tsx');
    expect(btn).toContain('Atualizar dados');
    expect(btn).toContain('Dados atualizados');
    expect(btn).not.toContain('/functions/v1/mcp');
  });

  it.each([
    '**endereços MAC são únicos na rede local.',
    'O **roteamento decide o caminho dos pacotes.',
    '**máquinas não determinísticas aceitam vários caminhos.',
    '**endereços MAC\nsão únicos** na rede local.',
    '**endereços <span>MAC</span> são únicos** na rede.',
  ])('não vaza ** órfão de abertura: %s', (content) => {
    const { container } = render(<ApostilaContentRenderer content={content} />);
    expect(container.textContent).not.toContain('**');
  });

  it('mantém negrito válido e potência em código', () => {
    const { container } = render(
      <ApostilaContentRenderer content={'Texto **importante** aqui.\n\n```python\nx = 2 ** 10\n```'} />,
    );
    expect(container.querySelector('strong')?.textContent).toContain('importante');
    expect(container.textContent).toContain('2 ** 10');
  });

  it('dedupe NP1 após resumo: corpo similar, tamanhos desiguais', () => {
    const base = Array.from({ length: 120 }, (_, i) =>
      `Na rede local o switch encaminha quadros pelo endereço físico da placa número ${i} sem inundar as demais portas do equipamento.`,
    ).join(' ');
    const shorter = base.slice(0, Math.floor(base.length * 0.45))
      .replace(/switch/g, 'comutador');
    expect(isSubstantialDuplicateContent(base, shorter)).toBe(true);
  });

  it('acentos e typo conhecidos', () => {
    expect(fixKnownAccents('Da Comutacao ao Roteamento')).toBe('Da Comutação ao Roteamento');
    expect(fixKnownAccents('gestão de projeos')).toBe('Gestão de Projetos');
    expect(fixKnownAccents('Programacao')).toBe('Programação');
  });

  it('card Continue usa fração rolada gravada', () => {
    const hook = source('src/hooks/useContinueWhereLeft.tsx');
    expect(hook).toContain('scroll_fraction');
    expect(hook).toContain('apostila_scroll_fraction_');
    const reader = source('src/pages/ApostilaReaderPage.tsx');
    expect(reader).toContain('scroll_fraction: fraction');
  });
});
