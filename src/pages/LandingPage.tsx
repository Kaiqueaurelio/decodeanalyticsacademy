import { useState, useRef, useEffect, useCallback, lazy } from 'react';
import { DeferredSection } from '@/components/DeferredSection';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ArrowRight, BookOpen, GraduationCap, Cpu, Brain,
  ChevronRight, Download, Smartphone, Layers, Rocket, Target,
  BarChart3, PenLine, Flame, TrendingUp, CheckCircle, Play,
} from 'lucide-react';
import logoDark from '@/assets/owl-icon-144.webp';
import heroPoster from '@/assets/login-hero.jpg';
import { Reveal } from '@/components/Reveal';

/* ─── SEÇÕES ABAIXO DA DOBRA: carregadas sob demanda (menor bundle inicial / LCP) ─── */
const TestimonialsSection = lazy(() => import('@/components/TestimonialsSection').then(m => ({ default: m.TestimonialsSection })));
const CreatorSection = lazy(() => import('@/components/CreatorSection').then(m => ({ default: m.CreatorSection })));
const LiveAppSection = lazy(() => import('@/components/LiveAppSection').then(m => ({ default: m.LiveAppSection })));
const SocialAndProjectsSection = lazy(() => import('@/components/SocialAndProjectsSection').then(m => ({ default: m.SocialAndProjectsSection })));
const AppShowcaseSection = lazy(() => import('@/components/landing/AppShowcaseSection').then(m => ({ default: m.AppShowcaseSection })));
const HowItWorksSection = lazy(() => import('@/components/landing/HowItWorksSection').then(m => ({ default: m.HowItWorksSection })));
const EllaFeatureSection = lazy(() => import('@/components/landing/EllaFeatureSection').then(m => ({ default: m.EllaFeatureSection })));
const PlatformEngineSection = lazy(() => import('@/components/landing/PlatformEngineSection').then(m => ({ default: m.PlatformEngineSection })));
const FaqSection = lazy(() => import('@/components/landing/FaqSection').then(m => ({ default: m.FaqSection })));

/**
 * Pré-carrega os chunks das seções em tempo ocioso, um de cada vez, para a
 * rolagem nunca esperar rede/compilação quando a seção chega perto. A
 * montagem continua sob demanda (DeferredSection); aqui só aquece o cache.
 * Respeita economia de dados do aparelho.
 */
const sectionChunkLoaders: Array<() => Promise<unknown>> = [
  () => import('@/components/landing/AppShowcaseSection'),
  () => import('@/components/landing/HowItWorksSection'),
  () => import('@/components/landing/EllaFeatureSection'),
  () => import('@/components/landing/PlatformEngineSection'),
  () => import('@/components/TestimonialsSection'),
  () => import('@/components/landing/FaqSection'),
  () => import('@/components/LiveAppSection'),
  () => import('@/components/CreatorSection'),
  () => import('@/components/SocialAndProjectsSection'),
];

function prefetchSectionChunks() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  let i = 0;
  const next = () => {
    if (i >= sectionChunkLoaders.length) return;
    const load = sectionChunkLoaders[i++];
    load().catch(() => {}).finally(() => schedule());
  };
  const schedule = () => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(next, { timeout: 2500 });
    } else {
      window.setTimeout(next, 350);
    }
  };
  schedule();
}


/**
 * Só monta a seção (e baixa o chunk) quando ela chega perto do viewport.
 * Antes todos os chunks eram baixados logo no mount, anulando o lazy.
 */
function LazySection({ children, minHeight }: { children: React.ReactNode; minHeight: string }) {
  return <DeferredSection minHeight={minHeight}>{children}</DeferredSection>;
}



/* ─── SECTION WRAPPER: usa o Reveal compartilhado (IntersectionObserver + reduced-motion) ─── */
function ScrollReveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <Reveal from="bottom" distance={24} delay={Math.min(delay * 400, 80)} className={className}>
      {children}
    </Reveal>
  );
}

/* ─── PARALLAX IMAGE ─── */
function ParallaxBlock({ children, speed = 0.3, className = '' }: { children: React.ReactNode; speed?: number; className?: string }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [speed * -100, speed * 100]);
  return (
    <motion.div ref={ref} style={{ y }} className={className}>
      {children}
    </motion.div>
  );
}

/* ─── GLOW ORB ─── */
function GlowOrb({ className, style }: { className: string; style?: React.CSSProperties }) {
  return <div className={`absolute rounded-full blur-[120px] pointer-events-none ${className}`} style={style} />;
}

/* ─── GRID BG ─── */
function CyberGrid() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute inset-0" style={{
        backgroundImage: `linear-gradient(rgba(0,240,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,0.03) 1px, transparent 1px)`,
        backgroundSize: '60px 60px',
      }} />
    </div>
  );
}

function TypewriterWords() {
  const [index, setIndex] = useState(0);
  const [displayText, setDisplayText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  // Fora da tela, a digitação pausa: sem re-render do hero a cada
  // 100–200ms competindo com a rolagem das seções de baixo.
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => setOnScreen(entries.some((e) => e.isIntersecting)),
      { rootMargin: '80px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!onScreen) return;
    const timeout = setTimeout(() => {
      const currentWord = words[index];
      if (isDeleting) {
        setDisplayText(currentWord.substring(0, displayText.length - 1));
        if (displayText.length === 0) {
          setIsDeleting(false);
          setIndex((prev) => (prev + 1) % words.length);
        }
      } else {
        setDisplayText(currentWord.substring(0, displayText.length + 1));
        if (displayText === currentWord) {
          setIsDeleting(true);
        }
      }
    }, isDeleting ? 100 : 200);
    return () => clearTimeout(timeout);
  }, [displayText, isDeleting, index, onScreen]);

  return (
    <span ref={ref} className="mt-2 block min-h-[1.2em] text-[#7fb3b0]">
      {displayText}
      <span className="ml-1 border-r-4 border-[#7fb3b0]" />
    </span>
  );
}


/* ─── DATA ─── */
const features = [
  { icon: BookOpen, name: 'Apostilas Interativas', desc: 'Conteúdo estruturado por disciplina com anotações', color: '#7fb3b0' },
  { icon: PenLine, name: 'Exercícios de Fixação', desc: 'Questões com gabarito e explicação detalhada', color: '#8b7bb8' },
  { icon: Brain, name: 'Flashcards Inteligentes', desc: 'Revisão espaçada para memorização eficiente', color: '#5f9e73' },
  { icon: Flame, name: 'Gamificação & XP', desc: 'Pontos, badges, streaks e ranking entre alunos', color: '#c08a3e' },
];

const words = ['Ciência da Computação.', 'Sistemas de Informação.', 'Engenharia da Computação.', 'inteligência.', 'eficiência.', 'tecnologia.', 'Modo ENEM 2026.', 'foco total.'];


const roadmap = [
  { phase: '01', title: 'Fundamentos', desc: 'Lógica de programação, matemática discreta e introdução à computação.', icon: Cpu },
  { phase: '02', title: 'Desenvolvimento', desc: 'Estrutura de dados, algoritmos, banco de dados e engenharia de software.', icon: Layers },
  { phase: '03', title: 'Especialização', desc: 'Redes, segurança, inteligência artificial e computação em nuvem.', icon: Brain },
  { phase: '04', title: 'Prática & Projetos', desc: 'Projetos integradores, estágio supervisionado e TCC.', icon: Target },
];



export default function LandingPage() {
  const navigate = useNavigate();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [appOrigin, setAppOrigin] = useState<string>('https://decodeanalyticsacademy.com.br');
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  // O vídeo de fundo roda sempre, em qualquer dispositivo; só é montado logo
  // após o primeiro paint para não atrasar o hero.
  const [bgVideoEnabled, setBgVideoEnabled] = useState(false);
  const [videoBlocked, setVideoBlocked] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);

  useEffect(() => {
    let raf = 0;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      raf = window.requestAnimationFrame(() => {
        setShowStickyCta(window.scrollY > 640);
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) {
      setAppOrigin(window.location.origin);
    }
  }, []);

  // O vídeo de fundo sempre roda: sem cortes por tamanho de tela, economia de
  // dados ou rolagem. Ele é apenas montado logo após o primeiro paint.
  useEffect(() => {
    const id = window.setTimeout(() => setBgVideoEnabled(true), 0);
    return () => window.clearTimeout(id);
  }, []);

  // Aquece os chunks das seções abaixo da dobra em tempo ocioso, para a
  // rolagem no celular não esperar a rede quando cada seção aparece.
  useEffect(() => {
    const id = window.setTimeout(prefetchSectionChunks, 1200);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!bgVideoEnabled) return;
    const video = heroVideoRef.current;
    if (!video) return;

    // iOS/Safari exige muted + playsinline definidos no elemento ANTES do play().
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    video.loop = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('x5-playsinline', 'true');
    video.setAttribute('disableRemotePlayback', 'true');

    let disposed = false;

    const startPlayback = () => {
      if (disposed) return;
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt
          .then(() => setVideoBlocked(false))
          .catch(() => {
            // Safari em Modo de Baixo Consumo bloqueia o autoplay:
            // liberamos na primeira interação do usuário (ou no botão de play).
            setVideoBlocked(true);
            armGestureUnlock();
          });
      }
    };

    let gestureArmed = false;
    const gestureEvents: Array<keyof DocumentEventMap> = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown', 'scroll'];
    const onGesture = () => {
      disarmGestureUnlock();
      void video.play().catch(() => {});
    };
    function armGestureUnlock() {
      if (gestureArmed || disposed) return;
      gestureArmed = true;
      gestureEvents.forEach((evt) =>
        document.addEventListener(evt, onGesture, { once: true, passive: true } as AddEventListenerOptions),
      );
    }
    function disarmGestureUnlock() {
      if (!gestureArmed) return;
      gestureArmed = false;
      gestureEvents.forEach((evt) => document.removeEventListener(evt, onGesture));
    }

    // Loop manual: alguns builds do Safari ignoram o atributo `loop` quando o
    // vídeo é retomado após ficar em background.
    const onEnded = () => {
      try {
        video.currentTime = 0;
      } catch { /* noop */ }
      startPlayback();
    };

    const onPlaying = () => { setVideoBlocked(false); setVideoPlaying(true); };

    startPlayback();
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', startPlayback);
    video.addEventListener('loadedmetadata', startPlayback);
    video.addEventListener('loadeddata', startPlayback);
    video.addEventListener('stalled', startPlayback);
    video.addEventListener('suspend', startPlayback);
    video.addEventListener('pause', startPlayback);
    video.addEventListener('ended', onEnded);

    // Mantém o movimento sempre que a aba/app volta a ficar visível (iOS dispara pagehide/pageshow).
    const onVisible = () => {
      if (document.visibilityState === 'visible') startPlayback();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', startPlayback);
    window.addEventListener('focus', startPlayback);

    // Rede de segurança: se por algum motivo o vídeo travar, retoma sozinho.
    const keepAlive = window.setInterval(() => {
      if (video.paused && document.visibilityState === 'visible') startPlayback();
    }, 3000);

    return () => {
      disposed = true;
      disarmGestureUnlock();
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', startPlayback);
      video.removeEventListener('loadedmetadata', startPlayback);
      video.removeEventListener('loadeddata', startPlayback);
      video.removeEventListener('stalled', startPlayback);
      video.removeEventListener('suspend', startPlayback);
      video.removeEventListener('pause', startPlayback);
      video.removeEventListener('ended', onEnded);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', startPlayback);
      window.removeEventListener('focus', startPlayback);
      window.clearInterval(keepAlive);
    };
  }, [bgVideoEnabled]);




  // Deixa body/html transparentes enquanto a landing estiver montada, para o vídeo de fundo (portal z:-1) aparecer.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.background;
    const prevBodyBg = body.style.background;
    html.style.background = '#14181d';
    body.style.background = 'transparent';
    return () => {
      html.style.background = prevHtmlBg;
      body.style.background = prevBodyBg;
    };
  }, []);


  const handleManualPlay = useCallback(() => {
    const video = heroVideoRef.current;
    if (!video) return;
    video.muted = true;
    void video.play().then(() => setVideoBlocked(false)).catch(() => setVideoBlocked(true));
  }, []);


  const handleInstallPWA = async () => {
    try {
      const deferredPrompt = (window as any).__pwaInstallPrompt;
      if (deferredPrompt && typeof deferredPrompt.prompt === 'function') {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') (window as any).__pwaInstallPrompt = null;
        return;
      }
    } catch (e) { console.warn('PWA prompt failed:', e); }
    setShowInstallGuide(true);
  };

  return (
    <div className="landing-shell dark min-h-dvh overflow-x-hidden selection:bg-primary/30 relative" style={{ color: '#e2e8f0' }}>

      {/* ═══ VIDEO DE FUNDO GLOBAL (portal em document.body para escapar de transforms de ancestrais) ═══ */}
      {typeof document !== 'undefined' && createPortal(
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
          style={{ zIndex: -1 }}
        >
          {/* Fallback estático: aparece se o autoplay for bloqueado (iOS/Safari) ou o vídeo não carregar.
              Quando o vídeo começa, o poster sai de cena: ele não fica
              composto sob o vídeo (translúcido) a página inteira. */}
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              opacity: videoPlaying ? 0 : 0.6,
              backgroundImage: `url(${heroPoster})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />


          {bgVideoEnabled && (
            <video
              ref={heroVideoRef}
              className="landing-bg-video relative h-full w-full scale-[1.03] object-cover opacity-60"
              autoPlay
              loop
              muted
              playsInline
              controls={false}
              disablePictureInPicture
              preload="auto"
              poster={heroPoster}
              // atributos legados necessários no Safari iOS
              webkit-playsinline="true"
              x5-playsinline="true"
              disableRemotePlayback
              src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_065045_c44942da-53c6-4804-b734-f9e07fc22e08.mp4"
            />

          )}
          <div className="landing-bg-scrim absolute inset-0" />


        </div>,
        document.body,
      )}

      {/* Autoplay bloqueado (iOS/Safari): botão para iniciar o vídeo manualmente */}
      {videoBlocked && (
        <button
          type="button"
          onClick={handleManualPlay}
          aria-label="Reproduzir vídeo de fundo"
          className="fixed bottom-20 right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-primary/40 bg-background/80 text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:bottom-5"
        >
          <Play className="h-5 w-5" fill="currentColor" />
        </button>
      )}




      {/* ═══ HERO / NAVEGAÇÃO ═══ */}
      <section className="relative isolate min-h-[min(100svh,1020px)] overflow-hidden">
        <CyberGrid />
        <div className="hero-video-vignette pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -z-10 hidden h-[527px] w-[min(984px,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14181d]/90 blur-[82px] sm:block"
          aria-hidden="true"
        />

        <div className="relative z-10 flex min-h-[min(100svh,1020px)] flex-col">
          <header className="px-5 py-5 sm:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between">
              <a href="/" className="flex items-center gap-3" aria-label="Decode Analytics Academy">
                <img
                  src={logoDark}
                  alt="Decode Analytics Academy"
                  width={36}
                  height={36}
                  decoding="async"
                  {...{ fetchpriority: 'high' } as any}
                  className="h-9 w-9 object-contain"
                />
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7fb3b0] xs:block sm:text-sm">Decode Analytics Academy</span>
              </a>
              <nav aria-label="Navegação principal" className="hidden items-center gap-7 md:flex">
                <a href="#recursos" className="text-sm text-white/80 transition-colors hover:text-white">Recursos</a>
                <a href="#roadmap" className="text-sm text-white/80 transition-colors hover:text-white">Trilha</a>
                <a href="#depoimentos" className="text-sm text-white/80 transition-colors hover:text-white">Depoimentos</a>
              </nav>
              <Button
                size="sm"
                onClick={() => navigate('/login')}
                className="rounded-full border border-white/15 bg-white/10 px-5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-white/20"
              >
                Entrar <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="mx-auto mt-4 h-px max-w-7xl bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </header>

          <main className="flex min-w-0 flex-1 items-center justify-center px-4 pb-12 pt-8 text-center sm:px-5">
            {/* Sem gate de JS/framer-motion: o texto do hero (elemento LCP) pinta
                no primeiro frame e a entrada é feita só por CSS. */}
            <div className="hero-entrance mx-auto max-w-5xl">

              <div className="mb-7 flex flex-wrap items-center justify-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-primary ">
                  <Target className="h-3.5 w-3.5" />
                  Preparação para o ENEM 2026
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/20 bg-purple-500/5 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-purple-200">
                  <Brain className="h-3.5 w-3.5 text-[#8b7bb8]" />
                  Assistente Ella Ribeiro
                </div>
              </div>
              <h1 className="max-w-4xl text-[2rem] font-bold leading-[0.98] tracking-[-0.04em] text-white min-[400px]:text-5xl sm:text-7xl md:text-8xl">
                Estude com
                <TypewriterWords />
              </h1>
              <p className="mx-auto mt-7 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
                Apostilas por semestre, exercícios comentados, flashcards e registro do seu progresso em cada disciplina.
              </p>
              <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Button
                  onClick={() => navigate('/login')}
                  className="group relative min-h-12 w-full max-w-full overflow-hidden rounded-full bg-[#7fb3b0] px-5 text-sm font-bold text-[#14181d] transition-all hover:bg-[#93c4c0] sm:w-auto sm:px-8"
                >
                  <span className="flex items-center gap-2">
                    Começar a estudar 
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Button>
                <Button
                  variant="outline"
                  asChild
                  className="min-h-12 w-full max-w-full rounded-full border-white/20 bg-white/5 px-5 text-sm font-semibold text-white transition-all hover:border-white/40 hover:bg-white/10 sm:w-auto sm:px-8"
                >
                  <a href="#recursos">Ver recursos</a>
                </Button>
              </div>
              <div className="mx-auto mt-12 grid max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
                <div className="hero-stat-card rounded-2xl border border-white/10 bg-[#1a1f26] p-4">
                  <p className="text-2xl font-bold text-[#7fb3b0]">48</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-400">Disciplinas</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#1a1f26] p-4">
                  <p className="text-sm font-bold text-white">Exercícios</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-400">Práticos e comentados</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#1a1f26] p-4">
                  <p className="text-sm font-bold text-white">Acesse onde estiver</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-400">Computador e celular</p>
                </div>
              </div>
              <div className="hero-signal mx-auto mt-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-[#7fb3b0]" />
                Conteúdo organizado por semestre e disciplina
              </div>
              <a href="#recursos" className="hero-scroll-cue mx-auto mt-7 flex w-fit flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55 transition-colors hover:text-white">
                Explore os recursos
                <span className="h-7 w-px bg-gradient-to-b from-[#7fb3b0] to-transparent" aria-hidden="true" />
              </a>
            </div>

          </main>

          <div className="hero-marquee-shell overflow-hidden border-t border-white/10 py-5" aria-label="Recursos da plataforma">
            <div className="hero-marquee flex w-max items-center gap-10 whitespace-nowrap text-sm font-semibold text-white/75 motion-reduce:animate-none">
              <span>Apostilas</span><span className="text-[#7fb3b0]">✦</span><span>Exercícios</span><span className="text-[#7fb3b0]">✦</span><span>Flashcards</span><span className="text-[#7fb3b0]">✦</span><span>Simulados</span><span className="text-[#7fb3b0]">✦</span><span>Progresso</span><span className="text-[#7fb3b0]">✦</span><span>Calendário</span><span className="text-[#7fb3b0]">✦</span>
              <span>Apostilas</span><span className="text-[#7fb3b0]">✦</span><span>Exercícios</span><span className="text-[#7fb3b0]">✦</span><span>Flashcards</span><span className="text-[#7fb3b0]">✦</span><span>Simulados</span><span className="text-[#7fb3b0]">✦</span><span>Progresso</span><span className="text-[#7fb3b0]">✦</span><span>Calendário</span><span className="text-[#7fb3b0]">✦</span>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ APP SHOWCASE (Veja por dentro) ═══ */}
      <LazySection minHeight="clamp(560px, calc(560px + 20vw), 860px)"><AppShowcaseSection /></LazySection>

      {/* ═══ COMO FUNCIONA + NÚMEROS ═══ */}
      <LazySection minHeight="clamp(540px, calc(1090px - 40vw), 940px)"><HowItWorksSection /></LazySection>

      {/* ═══ ELLA RIBEIRO — ASSISTENTE DE ESTUDOS ═══ */}
      <LazySection minHeight="clamp(1670px, calc(3620px - 140vw), 3120px)"><EllaFeatureSection /></LazySection>

      {/* ═══ SOB O CAPÔ: ENGENHARIA + BENEFÍCIOS ═══ */}
      <LazySection minHeight="clamp(1420px, calc(2820px - 100vw), 2470px)"><PlatformEngineSection /></LazySection>



      {/* ═══ RECURSOS ═══ */}
      <section id="recursos" className="relative py-12 md:py-16">
        <CyberGrid />
        <GlowOrb className="w-[400px] h-[300px] top-20 right-0" style={{ background: 'rgba(168,85,247,0.06)' } as any} />

        <div className="max-w-7xl mx-auto px-5 relative">
          <ScrollReveal>
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#7fb3b0' }}>
              <Rocket className="h-3 w-3 inline mr-2" />Recursos da Plataforma
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mt-3 leading-tight">
              Tudo para você
              <br />
              <span style={{ color: '#64748b' }}>estudar melhor.</span>
            </h2>
          </ScrollReveal>

          {/* Irregular grid: 1 large + rest small */}
          <div className="grid lg:grid-cols-3 gap-4 mt-10">
            {/* Featured card */}
            <ScrollReveal className="lg:col-span-2 lg:row-span-2" delay={0.1}>
              <div
                className="h-full rounded-xl p-8 md:p-10 relative overflow-hidden group transition-all duration-500"
                style={{ background: '#1a1f26', border: '1px solid rgba(0,240,255,0.1)' }}
              >
                <div className="absolute top-0 right-0 w-60 h-60 rounded-full blur-[100px] opacity-20" style={{ background: '#7fb3b0' }} />
                <div className="relative">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 rounded-lg" style={{ background: 'rgba(0,240,255,0.1)', border: '1px solid rgba(0,240,255,0.15)' }}>
                      <BookOpen className="h-6 w-6" style={{ color: '#7fb3b0' }} />
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.15em] px-2.5 py-1 rounded-full font-semibold" style={{ background: 'rgba(0,240,255,0.1)', color: '#7fb3b0' }}>
                      Em Destaque
                    </span>
                  </div>
                  <h3 className="text-2xl md:text-3xl font-bold mb-3">Apostilas Completas</h3>
                  <p className="text-sm md:text-base leading-relaxed max-w-md" style={{ color: '#94a3b8' }}>
                    Conteúdo estruturado e organizado por semestre e disciplina.
                    Disciplinas do 1º ao 8º semestre — com exercícios, resumos e material de apoio.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-6">
                    {['CC', 'SI', 'EC', '1º-8º Sem.', '48 Disciplinas'].map(tag => (
                      <span key={tag} className="px-2.5 py-1 rounded text-[10px] font-semibold uppercase tracking-wider" style={{ background: 'rgba(0,240,255,0.06)', color: '#7fb3b0', border: '1px solid rgba(0,240,255,0.12)' }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="mt-8">
                    <button onClick={() => navigate('/login')} className="inline-flex items-center gap-2 text-sm font-semibold group-hover:gap-3 transition-all" style={{ color: '#7fb3b0' }}>
                      Acessar apostilas <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* Feature cards */}
            {features.map((feat, i) => (
              <ScrollReveal key={feat.name} delay={0.15 + i * 0.08}>
                <div
                  className="rounded-xl p-5 h-full group transition-all duration-500 hover:translate-y-[-4px]"
                  style={{ background: '#0a0a12', border: '1px solid rgba(255,255,255,0.06)' }}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="p-2 rounded-lg" style={{ background: `${feat.color}10`, border: `1px solid ${feat.color}20` }}>
                      <feat.icon className="h-4 w-4" style={{ color: feat.color }} />
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold mb-1 group-hover:text-white transition-colors" style={{ color: '#cbd5e1' }}>{feat.name}</h4>
                  <p className="text-xs" style={{ color: '#475569' }}>{feat.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ ROADMAP / TRILHA ACADÊMICA ═══ */}
      <section id="roadmap" className="relative py-12 md:py-16" style={{ background: '#1a1f26' }}>
        <div className="max-w-7xl mx-auto px-5">
          <div className="grid lg:grid-cols-2 gap-16 items-start">
            {/* Left — sticky text */}
            <ScrollReveal>
              <div className="lg:sticky lg:top-28">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#8b7bb8' }}>
                  <Layers className="h-3 w-3 inline mr-2" />Trilha Acadêmica
                </span>
                <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mt-3 mb-5 leading-tight">
                  Do básico ao
                  <br />
                  <span style={{ color: '#8b7bb8' }}>avançado.</span>
                </h2>
                <p className="text-sm leading-relaxed max-w-md" style={{ color: '#94a3b8' }}>
                  Um plano de estudos organizado por semestre, no seu ritmo.
                  Cada fase constrói sobre a anterior com apostilas e exercícios práticos.
                </p>
                <button
                  onClick={() => navigate('/login')}
                  className="mt-8 inline-flex items-center gap-3 px-6 py-3 rounded-lg text-sm font-bold uppercase tracking-wider transition-all duration-300"
                  style={{ background: '#8b7bb8', color: '#fff' }}
                >
                  Iniciar trilha <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </ScrollReveal>

            {/* Right — roadmap cards */}
            <div className="space-y-4">
              {roadmap.map((step, i) => (
                <ScrollReveal key={step.phase} delay={i * 0.1}>
                  <div
                    className="rounded-xl p-6 relative group transition-all duration-500 hover:translate-x-2"
                    style={{ background: '#0a0a12', border: '1px solid rgba(168,85,247,0.08)' }}
                  >
                    <div className="flex items-start gap-5">
                      <div className="shrink-0 w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.15)' }}>
                        <step.icon className="h-5 w-5" style={{ color: '#8b7bb8' }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                          <span className="text-[10px] font-bold tracking-[0.15em]" style={{ color: '#8b7bb8' }}>{step.phase}</span>
                          <h4 className="text-sm font-bold">{step.title}</h4>
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: '#64748b' }}>{step.desc}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#8b7bb8' }} />
                    </div>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══ DASHBOARD PREVIEW — Sticky Apple-style ═══ */}
      <section className="relative py-12 md:py-16">
        <GlowOrb className="w-[500px] h-[400px] top-1/3 left-1/2 -translate-x-1/2" style={{ background: 'rgba(0,240,255,0.04)' } as any} />

        <div className="max-w-7xl mx-auto px-5">
          <ScrollReveal className="text-center mb-10">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#7fb3b0' }}>
              <BarChart3 className="h-3 w-3 inline mr-2" />Dashboard
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mt-3">
              Acompanhe sua
              <br />
              <span style={{ color: '#7fb3b0' }}>evolução.</span>
            </h2>
          </ScrollReveal>

          <ScrollReveal delay={0.2}>
            <ParallaxBlock speed={0.15}>
              <div
                className="rounded-2xl overflow-hidden mx-auto max-w-4xl"
                style={{ background: '#0a0a12', border: '1px solid rgba(0,240,255,0.1)', boxShadow: '0 20px 80px rgba(0,240,255,0.08)' }}
              >
                <div className="p-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
                    </div>
                    <span className="text-[10px] ml-2 uppercase tracking-wider" style={{ color: '#475569' }}>Decode Analytics Dashboard</span>
                  </div>
                </div>
                <div className="p-4 sm:p-6 md:p-8">
                  <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-4 mb-6">
                    {[
                      { label: 'Apostilas Lidas', value: '12', change: '+3 esta semana' },
                      { label: 'XP Total', value: '2,450', change: 'Nível 8' },
                      { label: 'Streak', value: '7 dias', change: 'Recorde: 14' },
                    ].map((m) => (
                      <div key={m.label} className="rounded-lg p-4" style={{ background: 'rgba(0,240,255,0.03)', border: '1px solid rgba(0,240,255,0.06)' }}>
                        <p className="text-[10px] uppercase tracking-wider mb-1" style={{ color: '#64748b' }}>{m.label}</p>
                        <p className="text-xl font-bold" style={{ color: '#7fb3b0' }}>{m.value}</p>
                        <p className="text-[10px] mt-1" style={{ color: '#475569' }}>{m.change}</p>
                      </div>
                    ))}
                  </div>
                  {/* Gráfico de XP da semana */}
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: '#64748b' }}>XP por dia</p>
                    <p className="text-[10px]" style={{ color: '#475569' }}>últimas 2 semanas</p>
                  </div>
                  <div className="rounded-lg p-4 h-32 flex items-end gap-1.5" style={{ background: 'repeating-linear-gradient(to top, rgba(255,255,255,0.05) 0, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 25%), rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)' }}>
                    {[40, 65, 45, 80, 55, 90, 70, 95, 60, 85, 75, 100].map((h, i) => (
                      // Altura final já no estilo: a barra existe mesmo sem
                      // animação, observador de rolagem ou JS de movimento.
                      // O crescimento é só transform (scaleY) via CSS.
                      <div
                        key={i}
                        aria-hidden="true"
                        className="xp-bar flex-1 rounded-sm"
                        style={{ height: `${h}%`, backgroundColor: '#5fb3a1', animationDelay: `${i * 30}ms` }}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-[9px] uppercase tracking-wider" style={{ color: '#475569' }} aria-hidden="true">
                    <span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span>
                  </div>
                </div>
              </div>
            </ParallaxBlock>
          </ScrollReveal>
        </div>
      </section>

      {/* ═══ POR QUE DECODE ═══ */}
      <section className="relative py-12 md:py-16" style={{ background: '#0d0d16' }}>
        <div className="max-w-7xl mx-auto px-5">
          <ScrollReveal className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold">
              Estude com
              <br />
              <span style={{ color: '#64748b' }}>inteligência.</span>
            </h2>
          </ScrollReveal>

          <div className="grid md:grid-cols-2 gap-4 max-w-4xl mx-auto">
            <ScrollReveal delay={0.1}>
              <div
                className="rounded-xl p-8 relative overflow-hidden group transition-all duration-500"
                style={{ background: '#0a0a12', border: '1px solid rgba(0,240,255,0.1)' }}
              >
                <div className="absolute top-0 right-0 w-40 h-40 rounded-full blur-[80px] opacity-10" style={{ background: '#7fb3b0' }} />
                <div className="relative">
                  <div className="p-3 rounded-lg inline-flex mb-5" style={{ background: 'rgba(0,240,255,0.1)', border: '1px solid rgba(0,240,255,0.15)' }}>
                    <TrendingUp className="h-5 w-5" style={{ color: '#7fb3b0' }} />
                  </div>
                  <h3 className="text-xl font-bold mb-2" style={{ color: '#7fb3b0' }}>Progresso Visível</h3>
                  <p className="text-sm leading-relaxed" style={{ color: '#94a3b8' }}>
                    Dashboard completo com gráficos de evolução, heatmap de estudos, ranking e acompanhamento por disciplina.
                  </p>
                  <ul className="mt-4 space-y-2">
                    {['Gráficos de Evolução', 'Heatmap de Estudos', 'XP & Níveis', 'Ranking entre Alunos'].map(item => (
                      <li key={item} className="flex items-center gap-2 text-xs" style={{ color: '#64748b' }}>
                        <div className="w-1 h-1 rounded-full" style={{ background: '#7fb3b0' }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.2}>
              <div
                className="rounded-xl p-8 relative overflow-hidden group transition-all duration-500"
                style={{ background: '#0a0a12', border: '1px solid rgba(168,85,247,0.1)' }}
              >
                <div className="absolute top-0 right-0 w-40 h-40 rounded-full blur-[80px] opacity-10" style={{ background: '#8b7bb8' }} />
                <div className="relative">
                  <div className="p-3 rounded-lg inline-flex mb-5" style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.15)' }}>
                    <CheckCircle className="h-5 w-5" style={{ color: '#8b7bb8' }} />
                  </div>
                  <h3 className="text-xl font-bold mb-2" style={{ color: '#8b7bb8' }}>Exercícios Práticos</h3>
                  <p className="text-sm leading-relaxed" style={{ color: '#94a3b8' }}>
                    Exercícios de fixação com gabarito comentado e explicações detalhadas para cada alternativa.
                  </p>
                  <ul className="mt-4 space-y-2">
                    {['Múltipla Escolha', 'Gabarito Comentado', 'Modo Simulado', 'Cronômetro Integrado'].map(item => (
                      <li key={item} className="flex items-center gap-2 text-xs" style={{ color: '#64748b' }}>
                        <div className="w-1 h-1 rounded-full" style={{ background: '#8b7bb8' }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>


      {/* ═══ FINAL CTA ═══ */}
      <section className="relative py-12 md:py-16">
        <GlowOrb className="w-[600px] h-[400px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ background: 'rgba(0,240,255,0.05)' } as any} />

        <ScrollReveal className="max-w-3xl mx-auto px-5 text-center relative">
          <h2 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-tight">
            Pare de improvisar.
            <br />
            Comece a
            <br />
            <span style={{ color: '#7fb3b0' }}>estudar de verdade.</span>
          </h2>
          <p className="text-sm mt-6 max-w-md mx-auto" style={{ color: '#94a3b8' }}>
            Apostilas, exercícios e flashcards organizados por disciplina e semestre.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-10">
            <button
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-lg text-sm font-bold uppercase tracking-wider transition-all duration-300"
              style={{ background: '#7fb3b0', color: '#14181d' }}
            >
              <GraduationCap className="h-4 w-4" /> Acessar plataforma
            </button>
            <button
              onClick={handleInstallPWA}
              className="inline-flex items-center gap-2 text-sm font-semibold transition-colors"
              style={{ color: '#64748b' }}
            >
              <Download className="h-4 w-4" /> Instalar app
            </button>
          </div>
        </ScrollReveal>
      </section>

      {/* ═══ PROVA SOCIAL ═══ */}
      <div id="depoimentos" className="scroll-mt-24"><LazySection minHeight="clamp(560px, calc(1160px - 43vw), 1000px)"><TestimonialsSection /></LazySection></div>

      {/* ═══ OBJEÇÕES: FAQ ═══ */}
      <LazySection minHeight="clamp(750px, 58vw, 800px)"><FaqSection /></LazySection>

      {/* ═══ APP AO VIVO / INSTALAÇÃO ═══ */}
      <LazySection minHeight="clamp(540px, calc(1000px - 32vw), 880px)"><LiveAppSection /></LazySection>

      {/* ═══ CREATOR / DE ALUNO PARA ALUNO ═══ */}
      <LazySection minHeight="clamp(860px, calc(1730px - 62vw), 1500px)"><CreatorSection /></LazySection>


      {/* ═══ REDES SOCIAIS + WRITELAB ═══ */}
      <LazySection minHeight="clamp(830px, calc(1480px - 46vw), 1310px)"><SocialAndProjectsSection /></LazySection>

      {/* ═══ CTA FIXO (mobile) — em portal para escapar de transforms de ancestrais ═══ */}
      {typeof document !== 'undefined' && createPortal(
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#14181d]/92 px-4 py-3 transition-transform duration-300 md:hidden ${showStickyCta ? 'translate-y-0' : 'translate-y-full'}`}
          style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-center gap-3">
            <Button
              onClick={() => navigate('/login')}
              className="min-h-11 min-w-0 flex-1 rounded-full bg-[#7fb3b0] px-3 text-sm font-bold text-[#14181d] hover:bg-[#93c4c0]"
            >
              Começar a estudar <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <button
              onClick={handleInstallPWA}
              aria-label="Instalar aplicativo"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>,
        document.body,
      )}


      {/* ═══ FOOTER ═══ */}

      <footer className="py-10 px-5" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="max-w-7xl mx-auto flex flex-col items-center gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src={logoDark}
              alt="Decode Analytics"
              width={32}
              height={32}
              loading="lazy"
              decoding="async"
              className="h-8 w-8 object-contain"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#7fb3b0' }}>Decode Analytics</span>
          </div>

          {/* Selo "feito por aluno" */}
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-[0.15em]"
            style={{
              background: 'rgba(0,240,255,0.06)',
              border: '1px solid rgba(0,240,255,0.2)',
              color: '#7fb3b0',
            }}
          >
            
            Feito por aluno · para alunos
          </div>

          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 mt-2">
            <a href="/termos" className="text-[10px] uppercase tracking-[0.15em] hover:text-primary transition-colors" style={{ color: '#64748b' }}>Termos de Uso</a>
            <a href="/transparencia" className="text-[10px] uppercase tracking-[0.15em] hover:text-primary transition-colors" style={{ color: '#64748b' }}>Transparência de Dados</a>
            
          </div>

          <p className="text-[10px] uppercase tracking-[0.15em] text-center mt-4" style={{ color: '#475569' }}>
            Desenvolvido por: Kaique Aurelio &amp; Decode Analytics
          </p>
        </div>
      </footer>

      {/* Install Guide Modal */}
      <Dialog open={showInstallGuide} onOpenChange={setShowInstallGuide}>
        <DialogContent className="max-w-sm" style={{ background: '#0a0a12', border: '1px solid rgba(0,240,255,0.1)', color: '#e2e8f0' }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Smartphone className="w-5 h-5" style={{ color: '#7fb3b0' }} />
              Instalar o App
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm" style={{ color: '#94a3b8' }}>
              Para instalar, abra o site publicado no navegador do seu celular:
            </p>
            <div className="p-3 rounded-lg" style={{ background: 'rgba(0,240,255,0.06)', border: '1px solid rgba(0,240,255,0.12)' }}>
              <p className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#7fb3b0' }}>Link:</p>
              <a
                href={appOrigin}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold underline break-all"
                style={{ color: '#7fb3b0' }}
              >
                {appOrigin.replace(/^https?:\/\//, '')}
              </a>

            </div>
            <div className="space-y-3 text-sm" style={{ color: '#94a3b8' }}>
              <div className="p-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <p className="font-semibold mb-1" style={{ color: '#e2e8f0' }}>iPhone / iPad (Safari)</p>
                <p>1. Abra no <strong>Safari</strong> → 2. <strong>Compartilhar ↑</strong> → 3. <strong>Adicionar à Tela</strong></p>
              </div>
              <div className="p-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <p className="font-semibold mb-1" style={{ color: '#e2e8f0' }}>Android (Chrome)</p>
                <p>1. Abra no <strong>Chrome</strong> → 2. <strong>Menu ⋮</strong> → 3. <strong>Instalar app</strong></p>
              </div>
            </div>
            <button
              onClick={() => setShowInstallGuide(false)}
              className="w-full py-2.5 rounded-lg text-sm font-semibold"
              style={{ background: '#7fb3b0', color: '#14181d' }}
            >
              Entendi
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
