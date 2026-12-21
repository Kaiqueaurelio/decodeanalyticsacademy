import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Reveal } from '@/components/Reveal';

const chips = [
  { label: 'Dashboard', color: '#5fb3a1' },
  { label: 'Apostilas', color: '#a855f7' },
  { label: 'Exercícios', color: '#22c55e' },
  { label: 'Gamificação', color: '#f59e0b' },
  { label: 'Flashcards', color: '#ec4899' },
  { label: 'Pomodoro', color: '#3b82f6' },
  { label: 'Biblioteca', color: '#06b6d4' },
];

export function AppShowcaseSection() {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Quem prefere menos movimento vê o poster, sem o tour rodando sozinho.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      videoRef.current?.pause();
    }
  }, []);

  return (
    <section className="relative py-12 md:py-16">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[800px] rounded-full blur-[140px] opacity-20" />
        <div className="absolute -bottom-40 right-0 w-[600px] h-[600px] rounded-full blur-[140px] opacity-20" />
      </div>

      <div className="relative max-w-6xl mx-auto px-6">
        <Reveal from="bottom" distance={24}>
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/5 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span className="text-xs tracking-[0.2em] text-cyan-300 font-semibold">VEJA POR DENTRO</span>
            </div>
            <h2 className="text-4xl md:text-6xl font-bold text-white tracking-tight leading-[1.05]">
              Tudo que você precisa para<br />
              <span className="text-primary">dominar sua graduação</span>
            </h2>
            <p className="mt-5 text-base md:text-lg text-white/55 max-w-2xl mx-auto">
              Um tour rápido pelo dia a dia na Academy: do dashboard ao ranking semanal.
            </p>
          </div>
        </Reveal>

        <Reveal from="bottom" distance={24} delay={60}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: '80px' }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto max-w-5xl"
          >
            {/* glow */}
            <div className="absolute -inset-6 rounded-3xl opacity-60 blur-2xl" />

            {/* device frame */}
            <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#08080f] shadow-2xl">
              {/* As cenas do tour ocupam o topo do quadro 1280x720 e a base
                  da janela do Dashboard é vazia: o corte 1280/540 pelo topo
                  preenche o quadro sem cortar títulos, cards ou o ranking. */}
              <video
                ref={videoRef}
                poster="/showcase/decode-app-tour-poster.jpg"
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                width={1280}
                height={720}
                className="block aspect-[1280/540] w-full h-auto object-cover object-top"
              >
                <source src="/showcase/decode-app-tour.webm" type="video/webm" />
                <source src="/showcase/decode-app-tour.mp4" type="video/mp4" />
              </video>
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-3 pt-10 sm:px-5"
                style={{ background: 'linear-gradient(to top, rgba(5,10,12,0.92), rgba(5,10,12,0))' }}
              >
                <span className="text-xs font-semibold text-white/90">Tour pela Academy</span>
                <span className="text-[11px] text-white/60">Dashboard · Apostilas · Exercícios · Biblioteca</span>
              </div>
            </div>

            {/* bottom shadow */}
            <div className="absolute -bottom-10 left-10 right-10 h-10 rounded-full blur-2xl opacity-50" />
          </motion.div>
        </Reveal>

        <Reveal from="bottom" distance={20} delay={120}>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
            {chips.map(c => (
              <div
                key={c.label}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide border"
                style={{ borderColor: `${c.color}44`, color: c.color, background: `${c.color}10` }}
              >
                {c.label}
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
