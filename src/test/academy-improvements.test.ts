import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('melhorias da Academy', () => {
  it('renderiza a aba Verificar Apostilas em vez de deixar a tela em branco', () => {
    const admin = read('src/pages/AdminPage.tsx');
    expect(admin).toContain("{tab === 'apostila-validation' && <ApostilaValidationDashboard externalQuery={searchQuery} />}");
  });

  it('não mostra mensagem de revisor convidado quando a fila falha para o admin', () => {
    const review = read('src/pages/RevisaoPage.tsx');
    expect(review).toContain('if (notAuthorized && !isAdmin)');
    expect(review).toContain('Tentar novamente');
    expect(review).toContain('função de revisão precisa ser verificada no servidor');
  });

  it('não expulsa o admin de link direto /admin na dupla chegada da sessão', () => {
    const auth = read('src/hooks/useAuth.tsx');
    expect(auth).toContain('roleResolvedForRef.current !== nextUser.id');
    expect(auth).not.toContain("authEvent !== 'SIGNED_IN'");
    expect(auth).not.toContain('cached?.userId === userId');
  });

  it('não quebra Segurança e Alertas reutilizando canal realtime inscrito', () => {
    expect(read('src/hooks/useSecurityAlerts.ts')).toContain('security-notifications-${');
    expect(read('src/components/admin/ApostilaCloningDashboard.tsx')).toContain('generation-jobs-updates-${');
  });

  it('não conta placeholders da grade como apostilas nem esconde publicada vazia', () => {
    const dash = read('src/components/AdminDashboard.tsx');
    expect(dash).toContain('publishedEmpty');
    expect(dash).toContain('Sem apostila ainda — clique para criar');
    expect(dash).not.toContain('v4.1.0');
  });

  it('editor sem botão morto e auditoria sem JSON bruto', () => {
    expect(read('src/components/admin/AdminNotionEditorHeader.tsx')).toContain('aria-label="Anexar Materiais" onClick={onOpenPanel}');
    const audit = read('src/components/admin/AcademicAuditPanel.tsx');
    expect(audit).toContain('safeMetadataSummary');
    expect(audit).not.toContain('{JSON.stringify(l.metadata)}');
  });

  it('explica que o progresso do leitor conta partes, não seções internas', () => {
    const reader = read('src/pages/ApostilaReaderPage.tsx');
    expect(reader).toContain('Progresso das partes');
    expect(reader).toContain("{totalLessons === 1 ? 'parte' : 'partes'}");
  });
});
