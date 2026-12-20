import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Printer, Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { speechChunks } from '@/lib/free-features';

/** Áudio com a voz do próprio aparelho (speechSynthesis) e PDF pela impressão — sem custo. */
export function ApostilaFreeActions({ title, getText }: { title: string; getText: () => string }) {
  const [state, setState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const queue = useRef<string[]>([]);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stop = () => { window.speechSynthesis?.cancel(); queue.current = []; setState('idle'); };
  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  const speakNext = () => {
    const next = queue.current.shift();
    if (!next) { setState('idle'); return; }
    const utter = new SpeechSynthesisUtterance(next);
    utter.lang = 'pt-BR';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('pt'));
    if (voice) utter.voice = voice;
    utter.onend = speakNext;
    utter.onerror = () => setState('idle');
    window.speechSynthesis.speak(utter);
  };

  const play = () => {
    if (!supported) return;
    if (state === 'paused') { window.speechSynthesis.resume(); setState('playing'); return; }
    stop();
    queue.current = speechChunks(`${title}. ${getText()}`);
    setState('playing');
    speakNext();
  };

  return (
    <>
      <style>{`@media print { header, nav, aside, footer, button, [data-print-hide] { display: none !important; } body { background: #fff !important; } }`}</style>
      {supported && state === 'idle' && (
        <Button type="button" variant="outline" size="lg" onClick={play}><Volume2 className="mr-2 h-4 w-4" /> Ouvir com voz do aparelho</Button>
      )}
      {supported && state === 'playing' && (
        <>
          <Button type="button" variant="outline" size="lg" onClick={() => { window.speechSynthesis.pause(); setState('paused'); }}><Pause className="mr-2 h-4 w-4" /> Pausar</Button>
          <Button type="button" variant="outline" size="lg" onClick={stop}><Square className="mr-2 h-4 w-4" /> Parar</Button>
        </>
      )}
      {supported && state === 'paused' && (
        <>
          <Button type="button" variant="outline" size="lg" onClick={play}><Play className="mr-2 h-4 w-4" /> Continuar</Button>
          <Button type="button" variant="outline" size="lg" onClick={stop}><Square className="mr-2 h-4 w-4" /> Parar</Button>
        </>
      )}
      <Button type="button" variant="outline" size="lg" onClick={() => window.print()}>
        <Printer className="mr-2 h-4 w-4" /> Baixar PDF / imprimir
      </Button>
    </>
  );
}
