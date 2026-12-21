import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Check, X, RotateCcw, Brain } from 'lucide-react';

interface FlashcardProps {
  question: string;
  answer: string;
  onRate: (difficulty: 'easy' | 'medium' | 'hard') => void;
}

export const Flashcard = ({ question, answer, onRate }: FlashcardProps) => {
  const [isFlipped, setIsFlipped] = useState(false);
  useEffect(() => { setIsFlipped(false); }, [question, answer]);

  const toggleCard = () => setIsFlipped((current) => !current);

  return (
    <div className="mx-auto h-[330px] w-full max-w-md sm:h-[360px]" style={{ perspective: 1000 }}>
      <motion.div
        style={{ transformStyle: 'preserve-3d' }}
        className="relative h-full w-full cursor-pointer rounded-2xl transition-all duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        onClick={toggleCard}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleCard();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={isFlipped ? 'Mostrar a pergunta do flashcard' : 'Mostrar a resposta do flashcard'}
        aria-pressed={isFlipped}
      >
        {/* Frente do Cartão */}
        <Card style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', pointerEvents: isFlipped ? 'none' : 'auto' }} aria-hidden={isFlipped} className="absolute inset-0 flex h-full w-full flex-col items-center justify-center border-2 border-primary/10 bg-card p-5 text-center shadow-xl sm:p-8">
          <div className="absolute top-4 left-4 text-primary/40">
            <Brain size={24} />
          </div>
          <span className="text-sm font-medium text-muted-foreground mb-4 uppercase tracking-wider">Pergunta</span>
          <h3 className="max-h-[190px] overflow-y-auto break-words whitespace-pre-wrap text-lg font-semibold leading-relaxed text-foreground sm:text-xl">{question}</h3>
          <p className="mt-6 text-xs italic text-muted-foreground sm:mt-8">Toque para ver a resposta</p>
        </Card>

        {/* Verso do Cartão */}
        <Card style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)', pointerEvents: isFlipped ? 'auto' : 'none', visibility: isFlipped ? 'visible' : 'hidden' }} aria-hidden={!isFlipped} className="absolute inset-0 flex h-full w-full flex-col items-center justify-center border-2 border-primary bg-primary/5 p-5 text-center shadow-xl sm:p-8">
          <span className="text-sm font-medium text-primary mb-4 uppercase tracking-wider">Resposta</span>
          <div className="flex-1 flex items-center">
            <p className="max-h-[185px] overflow-y-auto break-words whitespace-pre-wrap text-base font-medium leading-relaxed text-foreground sm:text-lg">{answer}</p>
          </div>
          
          <div className="mt-5 grid w-full grid-cols-3 gap-1.5 sm:mt-6 sm:gap-2">
            <Button 
              type="button"
              variant="outline" 
              size="sm" 
              className="min-w-0 flex-col gap-0.5 px-1 py-2 border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive/10 min-[400px]:flex-row min-[400px]:gap-1 min-[400px]:px-2"
              onClick={(e) => { e.stopPropagation(); onRate('hard'); }}
            >
              <X className="h-4 w-4 shrink-0" /> <span>Difícil</span>
            </Button>
            <Button 
              type="button"
              variant="outline" 
              size="sm" 
              className="min-w-0 flex-col gap-0.5 px-1 py-2 border-amber-500/35 bg-amber-500/5 text-amber-500 hover:bg-amber-500/10 min-[400px]:flex-row min-[400px]:gap-1 min-[400px]:px-2"
              onClick={(e) => { e.stopPropagation(); onRate('medium'); }}
            >
              <RotateCcw className="h-4 w-4 shrink-0" /> <span>Médio</span>
            </Button>
            <Button 
              type="button"
              variant="outline" 
              size="sm" 
              className="min-w-0 flex-col gap-0.5 px-1 py-2 border-emerald-500/35 bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500/10 min-[400px]:flex-row min-[400px]:gap-1 min-[400px]:px-2"
              onClick={(e) => { e.stopPropagation(); onRate('easy'); }}
            >
              <Check className="h-4 w-4 shrink-0" /> <span>Fácil</span>
            </Button>
          </div>
        </Card>
      </motion.div>
    </div>
  );
};
