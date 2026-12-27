import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const navigation = readFileSync('src/config/adminNav.ts', 'utf8');

describe('simplified admin navigation', () => {
  it('keeps daily work available with clear labels', () => {
    for (const label of ['Apostilas', 'Exercícios', 'Arquivos e Materiais', 'Alunos e Acessos', 'Avisos aos Alunos', 'Calendário']) {
      expect(navigation).toContain(label);
    }
  });

  it('keeps the NVIDIA provider clear and every section reachable in the 7 groups', () => {
    // Decisão 27/12/2026 (Admin 2.0): 7 seções e tudo que existe acessível,
    // incluindo auditoria/integrações — nada escondido, linguagem simples.
    const visibleGroups = navigation.slice(navigation.indexOf('export const ADMIN_NAV_GROUPS'));
    expect(visibleGroups).toContain("id: 'ai'");
    expect(visibleGroups).toContain('Provedor de IA (NVIDIA)');
    expect(visibleGroups).toContain("id: 'ella-audit'");
    expect(visibleGroups).toContain("id: 'mcp-settings'");
    for (const group of ['Visão geral', 'Alunos', 'Conteúdo', 'Comunidade', 'Relatórios', 'Qualidade', 'Configurações']) {
      expect(visibleGroups).toContain(`label: '${group}'`);
    }
  });
});
