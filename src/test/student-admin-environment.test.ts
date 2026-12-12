import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('separação entre área do aluno e Administração', () => {
  it('mantém uma única porta explícita no menu do aluno', () => {
    const sidebar = read('src/components/dashboard/StudentSidebar.tsx');

    expect(sidebar).toContain('Entrar na Administração');
    expect(sidebar).toContain('Área do aluno');
    expect(sidebar).not.toContain('Painel administrativo');
    expect(sidebar).not.toContain('Alunos e acessos');
    expect(sidebar).not.toContain('Administrador conectado');
  });

  it('não mistura atalhos administrativos nas telas de estudo', () => {
    const studentSurfaces = [
      'src/components/dashboard/DashboardTopbar.tsx',
      'src/pages/DashboardPage.tsx',
      'src/components/dashboard/HeroGreetingCard.tsx',
      'src/components/dashboard/SubjectFolderGrid.tsx',
      'src/components/dashboard/ApostilaCoverCard.tsx',
    ].map(read).join('\n');

    expect(studentSurfaces).not.toContain("navigate('/admin'");
    expect(studentSurfaces).not.toContain('Modo Administrador Ativo');
    expect(studentSurfaces).not.toContain('Painel de Gestão Rápida');
    expect(studentSurfaces).not.toContain('Gerenciar Matéria');
  });

  it('envolve as rotas administrativas em um ambiente próprio com saída clara', () => {
    const app = read('src/App.tsx');
    const shell = read('src/components/admin/AdminEnvironmentShell.tsx');

    expect(app.match(/<AdminEnvironmentShell>/g)?.length).toBeGreaterThanOrEqual(5);
    expect(app).toContain('function ReviewEnvironment()');
    expect(shell).toContain('Administração');
    expect(shell).toContain('Sair da Administração');
    expect(shell).toContain("navigate('/dashboard')");
  });

  it('mostra ao administrador, na área do aluno, somente apostilas publicadas', () => {
    const dashboardData = read('src/hooks/queries/useDashboardData.ts');

    expect(dashboardData).toContain("q = q.eq('published', true);");
    expect(dashboardData).not.toContain('if (!isAdmin)');
  });

  it('limita a Ella executiva ao ambiente de Administração', () => {
    const ellaChat = read('src/components/ella/EllaChat.tsx');
    const ellaSecurity = read('supabase/functions/ella-chat/security.ts');

    expect(ellaChat).toContain("location.pathname.startsWith('/admin')");
    expect(ellaChat).toContain("environment: adminEnvironment ? 'admin' : 'student'");
    expect(ellaSecurity).toContain('input.environment === "admin"');
  });
});
