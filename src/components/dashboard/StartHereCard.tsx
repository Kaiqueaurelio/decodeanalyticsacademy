import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { BookOpen, Check, MessageCircle, PenLine, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const DISMISSED_KEY = 'decode_start_here_dismissed';
const STARTED_KEY = 'decode_start_here_started';
const ELLA_KEY = 'decode_start_here_ella';

type Props = {
  apostilasIniciadas: number;
  answeredExercises: number;
};

/**
 * Primeira entrada com ação: card no topo do Dashboard para aluno novo.
 * Some quando os três passos estão feitos ou quando a pessoa fecha.
 * Quem já estuda (leitura em andamento sem ter visto o card) não vê.
 */
export function StartHereCard({ apostilasIniciadas, answeredExercises }: Props) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === 'true');
  const [ellaDone, setEllaDone] = useState(() => localStorage.getItem(ELLA_KEY) === 'true');
  const [started] = useState(() => {
    const wasStarted = localStorage.getItem(STARTED_KEY) === 'true';
    if (!wasStarted && apostilasIniciadas === 0) localStorage.setItem(STARTED_KEY, 'true');
    return wasStarted || apostilasIniciadas === 0;
  });

  const steps = [
    {
      label: 'Abrir uma apostila',
      hint: 'Escolha uma matéria e comece a ler',
      done: apostilasIniciadas > 0,
      icon: BookOpen,
      action: () => navigateWithViewTransition(navigate, '/dashboard#minhas-disciplinas'),
    },
    {
      label: 'Fazer 5 exercícios',
      hint: answeredExercises > 0 ? `${Math.min(answeredExercises, 5)} de 5 feitos` : 'Pratique o que leu',
      done: answeredExercises >= 5,
      icon: PenLine,
      action: () => navigateWithViewTransition(navigate, '/exercicios'),
    },
    {
      label: 'Perguntar pra Ella',
      hint: 'Tire uma dúvida com a assistente',
      done: ellaDone,
      icon: MessageCircle,
      action: () => {
        localStorage.setItem(ELLA_KEY, 'true');
        setEllaDone(true);
        navigateWithViewTransition(navigate, '/ella');
      },
    },
  ];

  if (dismissed || !started || steps.every((s) => s.done)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, 'true');
    setDismissed(true);
  };

  return (
    <section aria-label="Comece por aqui" className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Comece por aqui</h2>
          <p className="text-sm text-muted-foreground">Três passos rápidos pra pegar o ritmo do app.</p>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Fechar" onClick={dismiss}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.label}>
            <button
              type="button"
              onClick={step.action}
              className="flex w-full items-start gap-3 rounded-lg border border-border bg-background p-3 text-left transition-colors hover:border-primary/50"
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  step.done ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                }`}
              >
                {step.done ? <Check className="h-4 w-4" /> : index + 1}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${step.done ? 'text-muted-foreground line-through' : ''}`}>
                  {step.label}
                </span>
                <span className="block text-xs text-muted-foreground">{step.hint}</span>
              </span>
              <step.icon className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
