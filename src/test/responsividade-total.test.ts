import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Guardas da auditoria de responsividade total (21/12/2026):
 * de smartwatch (240px) a computador, nada vaza para fora da tela
 * e nenhum conteúdo é escondido para caber.
 */
function read(file: string) {
  return readFileSync(resolve(process.cwd(), file), 'utf8');
}

describe('responsividade total', () => {
  it('botão base quebra o texto em vez de forçar largura', () => {
    const button = read('src/components/ui/button.tsx');
    expect(button).toContain('max-w-full');
    expect(button).toContain('whitespace-normal');
    expect(button).not.toContain('whitespace-nowrap');
  });

  it('CSS global contém mídia, código, menus e diálogos', () => {
    const css = read('src/index.css');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('max-width: calc(100vw - 1rem)');
    expect(css).toContain('.apostila-prose .katex');
    expect(css).toMatch(/:where\(\.flex, \.grid\) > \* \{ min-width: 0; \}/);
  });

  it('caderno empilha em tela pequena em vez de espremer o editor', () => {
    const notebook = read('src/pages/NotebookPage.tsx');
    expect(notebook).toContain('flex-col');
    expect(notebook).toContain('md:flex-row');
    expect(notebook).not.toContain('aside className="w-64 shrink-0');
  });

  it('toolbar de seleção do leitor cabe em 240px', () => {
    const reader = read('src/pages/ApostilaReaderPage.tsx');
    expect(reader).toContain('max-w-[calc(100vw-1rem)]');
    expect(reader).toContain('flex-wrap justify-center');
  });

  it('CTA fixo da landing encolhe sem empurrar o botão de instalar', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).toContain('min-w-0 flex-1 rounded-full');
    expect(landing).toContain('shrink-0 items-center justify-center rounded-full border border-white/15');
  });

  it('diálogos têm margem em qualquer tela', () => {
    expect(read('src/components/ui/dialog.tsx')).toContain('w-[calc(100vw-2rem)]');
    expect(read('src/components/ui/alert-dialog.tsx')).toContain('w-[calc(100vw-2rem)]');
  });

  it('grades lg não espremem dentro do espaço com sidebar', () => {
    expect(read('src/pages/CommunityPage.tsx')).toContain('minmax(0,1fr)');
    expect(read('src/pages/PerformancePage.tsx')).toContain('lg:grid-cols-4 xl:grid-cols-8');
  });

  it('nenhuma página do aluno usa w-screen', () => {
    for (const file of [
      'src/pages/LandingPage.tsx',
      'src/pages/DashboardPage.tsx',
      'src/pages/NotebookPage.tsx',
      'src/pages/ApostilaReaderPage.tsx',
      'src/pages/CommunityPage.tsx',
      'src/pages/AdminPage.tsx',
    ]) {
      expect(read(file), file).not.toMatch(/(^|[\s"'`:])w-screen/);
    }
  });
});

describe('responsividade complementar', () => {
  it('topbar põe a busca em segunda linha abaixo de sm', () => {
    const topbar = read('src/components/dashboard/DashboardTopbar.tsx');
    expect(topbar).toContain('order-last');
    expect(topbar).toContain('basis-full');
    expect(topbar).toContain('sm:basis-0');
  });

  it('popover, hover-card e sino têm teto de viewport', () => {
    expect(read('src/components/ui/popover.tsx')).toContain('calc(100vw-1rem)');
    expect(read('src/components/ui/hover-card.tsx')).toContain('calc(100vw-1rem)');
    expect(read('src/components/NotificationBell.tsx')).toContain('w-[min(20rem,calc(100vw-1rem))]');
  });

  it('posição salva da Ella é limitada ao montar', () => {
    const ella = read('src/components/ella/EllaSidebar.tsx');
    expect(ella).toContain('limita ao montar');
    expect(ella).toContain('Math.max(8, window.innerWidth');
  });

  it('login e landing não espremem em 240px', () => {
    expect(read('src/pages/LoginPage.tsx')).toContain('min-[400px]:grid-cols-3');
    expect(read('src/pages/LandingPage.tsx')).toContain('grid-cols-1 min-[400px]:grid-cols-3');
  });

  it('folha A4 e popup de novidades cabem em tablet e tela baixa', () => {
    expect(read('src/index.css')).toContain('.editor-page-shell { max-width: 100%; }');
    expect(read('src/components/NewUpdatePopup.tsx')).toContain('max-h-[calc(100dvh-2rem)]');
  });

  it('shell do aluno reserva espaço para os fixos no fim da rolagem', () => {
    expect(read('src/components/dashboard/StudentAppShell.tsx')).toContain('safe-area-inset-bottom');
  });
});
