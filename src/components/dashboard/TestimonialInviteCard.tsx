import { useEffect, useState } from 'react';
import { MessageSquareQuote, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { TestimonialDialog } from '@/components/TestimonialDialog';
import { testimonialMilestone } from '@/lib/ano-novo';

type Props = {
  completedApostilas: number;
  answeredExercises: number;
  level?: number;
};

const SNOOZE_DAYS = 14;

/**
 * Convite de depoimento depois de um marco real (apostila concluída,
 * 50 exercícios ou nível 3+). Abre o fluxo existente do Perfil, com
 * aprovação antes de aparecer na página inicial — nada é publicado
 * sem o aluno escrever e a Administração aprovar. Quem já deixou
 * depoimento não vê; "Agora não" adia por 14 dias e o X dispensa
 * aquele marco de vez, sem insistência.
 */
export function TestimonialInviteCard({ completedApostilas, answeredExercises, level }: Props) {
  const { user } = useAuth();
  const [hasTestimonial, setHasTestimonial] = useState<boolean | null>(null);
  const [hidden, setHidden] = useState(false);

  const milestone = testimonialMilestone({ completedApostilas, answeredExercises, level });
  const storageKey = user && milestone ? `academy-convite-depoimento-${user.id}-${milestone.key}` : null;

  useEffect(() => {
    if (!user || !milestone) return;
    let active = true;
    supabase
      .from('testimonials')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .then(({ count, error }) => {
        if (!active || error) return;
        setHasTestimonial((count || 0) > 0);
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, milestone?.key]);

  if (!user || !milestone || hasTestimonial !== false || hidden || !storageKey) return null;

  const stored = localStorage.getItem(storageKey);
  if (stored === 'dispensado') return null;
  if (stored && stored.startsWith('adiado:')) {
    const until = Number(stored.slice('adiado:'.length));
    if (Number.isFinite(until) && Date.now() < until) return null;
  }

  const snooze = () => {
    localStorage.setItem(storageKey, `adiado:${Date.now() + SNOOZE_DAYS * 86_400_000}`);
    setHidden(true);
  };
  const dismiss = () => {
    localStorage.setItem(storageKey, 'dispensado');
    setHidden(true);
  };

  return (
    <section
      aria-label="Convite para deixar depoimento"
      className="rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MessageSquareQuote aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{milestone.label}. Quer contar como foi?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Seu depoimento ajuda quem está chegando a confiar no caminho. Ele só aparece na
              página inicial depois da sua escrita e da aprovação — nada sai em seu nome sem
              você mandar.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <TestimonialDialog
                trigger={
                  <Button size="sm" className="h-auto gap-1.5 whitespace-normal py-2 text-left">
                    <MessageSquareQuote aria-hidden="true" className="h-3.5 w-3.5" />
                    Deixar depoimento
                  </Button>
                }
              />
              <Button size="sm" variant="outline" onClick={snooze}>
                Agora não
              </Button>
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          aria-label="Não mostrar este convite de novo"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}
