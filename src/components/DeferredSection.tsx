import { useEffect, useRef, useState, Suspense, type ReactNode } from 'react';

interface DeferredSectionProps {
  children: ReactNode;
  /** Altura reservada enquanto a seção não é montada (evita salto de layout). */
  minHeight?: string;
  /** Antecedência para começar a carregar o chunk. */
  rootMargin?: string;
}

/**
 * Só monta (e portanto só baixa o chunk lazy) quando a seção está próxima
 * do viewport. Reduz drasticamente o JS baixado/executado no carregamento.
 */
export function DeferredSection({
  children,
  minHeight = '60vh',
  rootMargin = '2000px 0px',
}: DeferredSectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShow(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    // Rede de segurança: rolagem rápida ou observador falho não pode
    // deixar a seção como faixa vazia de placeholder. A leitura de posição
    // é limitada a uma por frame (rAF): sem isso, cada seção pendente lia
    // getBoundingClientRect a cada evento de scroll e travava a rolagem
    // no celular.
    let raf = 0;
    let ticking = false;
    const check = () => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight + 2000) setShow(true);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      raf = window.requestAnimationFrame(() => {
        ticking = false;
        check();
      });
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(raf);
    };
  }, [show, rootMargin]);

  return (
    <div ref={ref} style={show ? undefined : { minHeight }}>
      {show ? (
        <Suspense fallback={<div style={{ minHeight }} aria-hidden="true" />}>{children}</Suspense>
      ) : null}
    </div>
  );
}
