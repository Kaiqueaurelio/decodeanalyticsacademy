import { computeAdminHealth } from './admin-health';
import { isTestAccount } from './test-account';
import { dedupeBooks } from './admin-library';

describe('computeAdminHealth (fonte única Central x Revisão)', () => {
  const base = {
    apostilaIds: ['a', 'b', 'c', 'd'],
    structuralIssueIds: [] as string[],
    diagnosticAffected: 0,
    reviewPendingIds: [] as string[],
    incompleteIds: [] as string[],
  };

  it('100% só quando todas as fontes estão limpas', () => {
    expect(computeAdminHealth(base).score).toBe(100);
    expect(computeAdminHealth(base).totalPending).toBe(0);
  });

  it('1 pendente na Revisão derruba a saúde da Central', () => {
    const health = computeAdminHealth({ ...base, reviewPendingIds: ['b'] });
    expect(health.score).toBe(75);
    expect(health.reviewPending).toBe(1);
    expect(health.totalPending).toBe(1);
  });

  it('fonte não carregada não vira zero nem 100%', () => {
    const health = computeAdminHealth({ ...base, reviewPendingIds: null });
    expect(health.score).toBeNull();
    expect(health.complete).toBe(false);
    expect(health.totalPending).toBeNull();
  });

  it('união sem dupla contagem entre fontes', () => {
    const health = computeAdminHealth({
      ...base,
      structuralIssueIds: ['a'],
      reviewPendingIds: ['a', 'b'],
      incompleteIds: ['b'],
      diagnosticAffected: 1,
    });
    expect(health.affected).toBe(2);
    expect(health.score).toBe(50);
  });
});

describe('isTestAccount', () => {
  it('marca contas de teste óbvias', () => {
    expect(isTestAccount({ full_name: '[TESTE BOT] Aluno' })).toBe(true);
    expect(isTestAccount({ email: 'teste.evasive@gmail.com' })).toBe(true);
    expect(isTestAccount({ email: 'aluno.teste@escola.com' })).toBe(true);
    expect(isTestAccount({ full_name: 'Conta de Teste' })).toBe(true);
  });

  it('não marca aluno real', () => {
    expect(isTestAccount({ full_name: 'Maria Silva', email: 'maria.silva@gmail.com', ra: 'G802144' })).toBe(false);
    expect(isTestAccount({ full_name: 'Testemunha ocular', email: 'joao@escola.com' })).toBe(false);
    expect(isTestAccount({})).toBe(false);
  });
});

describe('dedupeBooks', () => {
  it('agrupa re-upload da mesma obra e prefere publicado com capa', () => {
    const result = dedupeBooks([
      { id: '1', title: 'Cálculo I', author: 'Autor', file_url: 'a.pdf', cover_url: null, published: false, created_at: '2026-01-01' },
      { id: '2', title: 'calculo i (1)', author: 'autor', file_url: 'b.pdf', cover_url: 'capa.jpg', published: true, created_at: '2026-01-02' },
      { id: '3', title: 'Álgebra', author: 'Autor', file_url: 'c.pdf', cover_url: null, published: true, created_at: '2026-01-03' },
    ]);
    expect(result).toHaveLength(2);
    const calculo = result.find((r) => r.copies === 2);
    expect(calculo?.book.id).toBe('2');
    expect(calculo?.duplicateIds).toEqual(['1']);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('contratos da frente Administração', () => {
  it('Central usa a mesma fila da Revisão e a auditoria de pendências', () => {
    const dashboard = source('src/components/AdminDashboard.tsx');
    expect(dashboard).toContain("rpc as any)('get_review_queue')");
    expect(dashboard).toContain('computeAdminHealth');
    expect(dashboard).toContain('auditApostilaPendencias');
  });

  it('Segurança mostra falhas de login do log, separadas dos alertas', () => {
    const panel = source('src/components/admin/SecurityAlertsPanel.tsx');
    expect(panel).toContain("eq('event_type', 'login_failed')");
    expect(panel).toContain('falha(s) de login no log');
  });

  it('selo Atual marca a versão em uso, não o primeiro item filtrado', () => {
    const panel = source('src/components/admin/VersionHistoryPanel.tsx');
    expect(panel).toContain('release.version === build.version');
    expect(panel).not.toContain('index === 0');
  });

  it('editor mostra questões reais e um único SALVAR no cabeçalho', () => {
    const workbench = source('src/pages/AdminApostilaWorkbench.tsx');
    expect(workbench).not.toContain('em breve integrada');
    expect(workbench).toContain("rpc('admin_list_exercises')");
    const header = source('src/components/admin/AdminNotionEditorHeader.tsx');
    expect(header.match(/^\s+SALVAR$/gm)).toHaveLength(1);
  });

  it('senha inicial nunca é exibida em texto claro', () => {
    const dialog = source('src/components/admin/AdminCreateUserDialog.tsx');
    expect(dialog).toContain('type="password"');
    expect(dialog).not.toContain('Senha inicial: ${password}');
  });

  it('botão Materiais não mostra zero antes de consultar o vínculo', () => {
    const manager = source('src/components/ApostilaMaterialsManager.tsx');
    expect(manager).toContain("linkedCount === null ? '…' : linkedCount");
  });
});
