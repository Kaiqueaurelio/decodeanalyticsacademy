import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Guardas de performance da landing ao rolar (21/12/2026):
 * seção pré-carrega antes de entrar na tela, animação dispara cedo
 * e termina rápido, e o pacote inicial não arrasta PDF/gráficos.
 */
function read(file: string) {
  return readFileSync(resolve(process.cwd(), file), 'utf8');
}

describe('landing rápida ao rolar', () => {
  it('seção preguiçosa começa a carregar bem antes do viewport', () => {
    const deferred = read('src/components/DeferredSection.tsx');
    expect(deferred).toContain("rootMargin = '2000px 0px'");
  });

  it('Reveal dispara antes de entrar e anima em 0.35s com delay limitado', () => {
    const reveal = read('src/components/Reveal.tsx');
    expect(reveal).toContain("rootMargin: '0px 0px 160px 0px'");
    expect(reveal).toContain('opacity 0.25s');
    expect(reveal).toContain('Math.min(delay, 120)');
    expect(reveal).not.toContain('-40px');
  });

  it('landing usa logo leve e distância/delay curtos', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).toContain('owl-icon-144.webp');
    expect(landing).not.toContain("from '@/assets/owl-icon.png'");
    expect(landing).toContain('distance={24}');
  });

  it('seções da landing não esperam entrar fundo na tela para animar', () => {
    for (const file of [
      'src/components/landing/EllaFeatureSection.tsx',
      'src/components/landing/AppShowcaseSection.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toMatch(/margin: '-\d+px'/);
      expect(source).toContain("margin: '80px'");
    }
  });

  it('tour do app prefere o vídeo leve e imagens têm dimensões', () => {
    const showcase = read('src/components/landing/AppShowcaseSection.tsx');
    expect(showcase.indexOf('decode-app-tour.webm')).toBeLessThan(
      showcase.indexOf('decode-app-tour.mp4'),
    );
    const ella = read('src/components/landing/EllaFeatureSection.tsx');
    expect(ella).toContain('decoding="async"');
    expect(ella).toContain('width={384}');
  });

  it('visitante sem sessão não pré-carrega telas internas pesadas', () => {
    const main = read('src/main.tsx');
    expect(main).toContain('hasSession');
    expect(main).toContain("key.includes('auth-token')");
  });

  it('seções da landing não usam content-visibility (respiro preto ao rolar)', () => {
    const css = read('src/styles/landing-motion.css');
    expect(css).not.toMatch(/\.landing-shell > section[^{]*\{[^}]*content-visibility/);
    expect(css).not.toContain('contain-intrinsic-size: auto 640px');
  });

  it('placeholder de cada seção preguiçosa tem altura própria, não 55vh genérico', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).not.toContain('minHeight="55vh"');
    expect(landing.match(/<LazySection minHeight=/g)).toHaveLength(9);
  });

  it('espaçamento vertical das seções não soma respiro de 1/4 da tela', () => {
    for (const file of [
      'src/pages/LandingPage.tsx',
      'src/components/landing/AppShowcaseSection.tsx',
      'src/components/landing/EllaFeatureSection.tsx',
      'src/components/landing/PlatformEngineSection.tsx',
      'src/components/TestimonialsSection.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toContain('py-28');
      expect(source).not.toContain('md:py-36');
      expect(source).not.toContain('md:py-32');
    }
  });

  it('gráfico do mockup nunca fica vazio e vídeo do tour reserva espaço', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).not.toContain('initial={{ height: 0 }}');
    const showcase = read('src/components/landing/AppShowcaseSection.tsx');
    // Corte pelo topo: a base da janela do Dashboard no tour é vazia.
    expect(showcase).toContain('aspect-[1280/540]');
    expect(showcase).toContain('object-top');
    expect(showcase).toContain('width={1280}');
    expect(showcase).toContain('preload="metadata"');
    expect(showcase).toContain('Tour pela Academy');
  });

  it('barras do XP existem sem animação nem observador de rolagem', () => {
    const landing = read('src/pages/LandingPage.tsx');
    // Altura final no estilo inline, sem whileInView segurando a barra.
    expect(landing).toContain("className=\"xp-bar flex-1 rounded-sm\"");
    expect(landing).toContain('height: `${h}%`');
    const css = read('src/styles/landing-motion.css');
    expect(css).toContain('.xp-bar');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('respiro entre seções fica elegante, sem faixa preta grande', () => {
    for (const file of [
      'src/pages/LandingPage.tsx',
      'src/components/landing/AppShowcaseSection.tsx',
      'src/components/landing/EllaFeatureSection.tsx',
      'src/components/landing/PlatformEngineSection.tsx',
      'src/components/landing/HowItWorksSection.tsx',
      'src/components/landing/FaqSection.tsx',
      'src/components/TestimonialsSection.tsx',
      'src/components/CreatorSection.tsx',
      'src/components/SocialAndProjectsSection.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toContain('py-16 md:py-24');
      expect(source).not.toContain('py-16 sm:py-24');
      expect(source).not.toContain('py-20 px-5');
    }
    const landing = read('src/pages/LandingPage.tsx');
    // hero com teto: janela alta não vira faixa vazia
    expect(landing).toContain('min-h-[min(100svh,1020px)]');
    expect(landing).not.toContain('min-h-screen');
  });

  it('barras do gráfico têm cor sólida visível, não gradiente anulado', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).toContain("backgroundColor: '#5fb3a1'");
    expect(landing).not.toContain('linear-gradient(to top, rgba(0,240,255');
    expect(landing).toContain('XP por dia');
  });

  it('conteúdo aparece mesmo se o observador de rolagem falhar', () => {
    const reveal = read('src/components/Reveal.tsx');
    expect(reveal).toContain('threshold: 0');
    expect(reveal).toContain('setTimeout(() => setVisible(true), 2500)');
    const deferred = read('src/components/DeferredSection.tsx');
    // Rede de segurança continua existindo, mas limitada a uma leitura
    // de posição por frame (onScroll agenda check via rAF).
    expect(deferred).toContain('check();');
    expect(deferred).toContain("addEventListener('scroll', onScroll, { passive: true })");
    expect(deferred).toContain('window.requestAnimationFrame');
  });

  it('utilitários compartilhados não arrastam gráficos/PDF para o pacote inicial', () => {
    const vite = read('vite.config.ts');
    expect(vite).toContain('vendor-utils');
    expect(vite).toContain('clsx|tailwind-merge|class-variance-authority');
    expect(vite).toContain('vite/preload-helper');
  });

  it('seções pendentes não leem posição a cada evento de scroll', () => {
    const deferred = read('src/components/DeferredSection.tsx');
    expect(deferred).toContain("rootMargin = '2000px 0px'");
    expect(deferred).toContain('requestAnimationFrame');
    expect(deferred).not.toContain("addEventListener('scroll', check");
  });

  it('chunks das seções são pré-carregados em tempo ocioso', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).toContain('prefetchSectionChunks');
    expect(landing).toContain('requestIdleCallback');
    expect(landing).toContain('saveData');
  });

  it('poster sai de cena quando o vídeo começa e digitação pausa fora da tela', () => {
    const landing = read('src/pages/LandingPage.tsx');
    expect(landing).toContain('videoPlaying');
    expect(landing).toContain('opacity: videoPlaying ? 0 : 0.6');
    expect(landing).toContain('onScreen');
  });

  it('blur decorativo tem raio menor no celular e Reveal sem will-change permanente', () => {
    const css = read('src/styles/landing-motion.css');
    expect(css).toContain('@media (max-width: 768px)');
    expect(css).toContain('filter: blur(48px)');
    const reveal = read('src/components/Reveal.tsx');
    expect(reveal).not.toContain("willChange: visible ? 'auto' : 'opacity, transform'");
  });
});
