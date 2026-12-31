import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PenLine, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { getEllaAvatarUrl } from '@/lib/ellaAvatar';
import { todayIsoInSaoPaulo } from '@/lib/agenda-estudos';
import { comebackState } from '@/lib/ano-novo';

/**
 * Convite pra voltar, dentro da Comunidade: aparece só para quem
 * está há 3+ dias sem estudo registrado (study_history real), com
 * ações reais — responder à pergunta da semana (só preenche o
 * compositor), fazer exercícios ou ver o desafio. Dispensável;
 * dispensado, só volta a aparecer em outro dia. Nada é publicado
 * em nome do aluno.
 */
export function ConviteVoltaCard({ onAnswerWeekly }: { onAnswerWeekly: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [daysAway, setDaysAway] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const today = todayIsoInSaoPaulo();
  const storageKey = user ? `academy-convite-volta-${user.id}` : null;

  useEffect(() => {
    if (!user) return;
    if (storageKey && localStorage.getItem(storageKey) === today) {
      setDismissed(true);
      return;
    }
    let active = true;
    supabase
      .from('study_history')
      .select('date')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error) return;
        const state = comebackState(data?.date);
        if (state.show) setDaysAway(state.daysAway);
      });
    return () => { active = false; };
  }, [user, storageKey, today]);

  if (!user || dismissed || daysAway === null) return null;

  const dismiss = () => {
    if (storageKey) localStorage.setItem(storageKey, today);
    setDismissed(true);
  };

  return (
    <Card className="mb-4 p-4" aria-label="Convite para voltar a estudar">
      <div className="flex items-start gap-3">
        <img
          src={getEllaAvatarUrl()}
          alt="Ella Ribeiro"
          className="h-10 w-10 shrink-0 rounded-full object-cover"
          loading="lazy"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-primary">Ella</p>
          <p className="mt-1 text-sm">
            Faz {daysAway} dias que você não estuda por aqui — senti sua falta. Sem culpa:
            volta com um passo pequeno hoje?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" className="h-auto gap-1.5 whitespace-normal py-2 text-left" onClick={onAnswerWeekly}>
              <PenLine aria-hidden="true" className="h-3.5 w-3.5" />
              Responder à pergunta da semana
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-auto whitespace-normal py-2 text-left"
              onClick={() => navigateWithViewTransition(navigate, '/exercicios')}
            >
              Fazer exercícios
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-auto whitespace-normal py-2 text-left"
              onClick={() => navigateWithViewTransition(navigate, '/dashboard#desafio-janeiro')}
            >
              Ver o desafio de janeiro
            </Button>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          aria-label="Dispensar convite por hoje"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}
