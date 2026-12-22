import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

// Rodada "rumo ao 10" — experiência: erro de consulta nunca vira vazio falso,
// todo erro tem "tentar novamente" na própria tela e o aluno não vê inglês
// nem jargão nos controles básicos.
describe('experiência: estados, acessibilidade e textos', () => {
  it('Biblioteca, Vídeos, Exercícios, Revisão e Comunidade distinguem erro de vazio', () => {
    for (const page of [
      'src/pages/BibliotecaPage.tsx',
      'src/pages/VideoLessonsPage.tsx',
      'src/pages/ExerciciosIndexPage.tsx',
      'src/pages/ReviewPage.tsx',
      'src/pages/CommunityPage.tsx',
      'src/pages/EventsPage.tsx',
    ]) {
      const src = read(page);
      expect(src, page).toContain('Tentar novamente');
      expect(src, page).toMatch(/loadError|channelsError|postsError/);
    }
    // Comunidade não anuncia "nenhum canal" enquanto ainda carrega.
    expect(read('src/pages/CommunityPage.tsx')).toContain('Carregando canais');
    expect(read('src/pages/BibliotecaPage.tsx')).toContain('Limpar busca e filtros');
  });

  it('Cursos não mostra zero falso enquanto carrega ou quando falha', () => {
    const src = read('src/pages/CoursesPage.tsx');
    expect(src).toContain("loading || loadError ? '…'");
    expect(src).toContain('Carregando catálogo');
  });

  it('controles básicos em português, sem inglês vazando', () => {
    expect(read('src/components/ui/dialog.tsx')).toContain('sr-only">Fechar');
    expect(read('src/components/ui/pagination.tsx')).toContain('<span>Anterior</span>');
    expect(read('src/components/ui/pagination.tsx')).toContain('<span>Próxima</span>');
    expect(read('src/components/ui/carousel.tsx')).toContain('Próximo item');
    expect(read('src/components/ui/sidebar.tsx')).toContain('Alternar menu lateral');
    for (const page of ['src/pages/ReviewPage.tsx', 'src/pages/ApostilaPage.tsx', 'src/pages/ExercisesPage.tsx']) {
      expect(read(page), page).not.toContain('Voltar ao Dashboard');
    }
    // Jargão do algoritmo fora da tela do aluno.
    expect(read('src/pages/ReviewPage.tsx')).not.toContain('algoritmo SM-2');
  });

  it('botões só-ícone das telas principais têm nome acessível', () => {
    expect(read('src/components/NewUpdatePopup.tsx')).toContain('aria-label="Fechar aviso"');
    expect(read('src/pages/NotebookPage.tsx')).toContain('aria-label="Nova página"');
    expect(read('src/components/MarkdownEditor.tsx')).toContain('aria-label="Abrir sumário"');
    expect(read('src/pages/MaterialsPage.tsx')).toContain('aria-label="Fechar imagem ampliada"');
    expect(read('src/components/ApostilaMaterials.tsx')).toContain("aria-label={playing ? 'Pausar áudio' : 'Ouvir áudio'}");
    expect(read('src/pages/MaterialsPage.tsx')).toContain('aria-label="Voltar 15 segundos"');
  });

  it('imagens do painel carregam preguiçosas e listeners de áudio têm cleanup', () => {
    expect(read('src/components/dashboard/SubjectFolderGrid.tsx')).toContain('loading="lazy" decoding="async"');
    expect(read('src/components/dashboard/FeaturedJobsWidget.tsx')).toContain('width="32" height="32"');
    expect(read('src/components/ApostilaAudios.tsx')).toContain("removeEventListener('timeupdate', onTime)");
    expect(read('src/components/ApostilaMaterials.tsx')).toContain("removeEventListener('timeupdate', onTime)");
  });
});
