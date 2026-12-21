import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import { Check, Circle, CircleDot, Map as MapIcon } from 'lucide-react';
import { journeySteps, type JourneyState } from '@/lib/gamificacao';

type Props = {
  apostilas: Array<{ id: string; title: string; category?: string | null }>;
  readingProgress: Record<string, { status: string } | undefined>;
};

const STATE_LABEL: Record<JourneyState, string> = {
  concluida: 'Concluída',
  atual: 'Você está aqui',
  proxima: 'Próxima',
};

/**
 * Mapa de jornada: trilha visual das apostilas da disciplina, na ordem,
 * com estado real de leitura. Sem cadeado: tudo continua clicável —
 * quem precisa pular pra matéria da prova não é punido.
 */
export function MapaJornadaCard({ apostilas, readingProgress }: Props) {
  const navigate = useNavigate();

  const disciplines = useMemo(() => {
    const byCategory = new Map<string, Props['apostilas']>();
    for (const apostila of apostilas) {
      if (apostila.id.startsWith('placeholder-')) continue;
      const category = apostila.category?.trim() || 'Geral';
      byCategory.set(category, [...(byCategory.get(category) || []), apostila]);
    }
    return [...byCategory.entries()]
      .filter(([, items]) => items.length > 0)
      .map(([category, items]) => ({ category, items }));
  }, [apostilas]);

  const defaultDiscipline = useMemo(() => {
    const inProgress = disciplines.find(({ items }) =>
      items.some((a) => readingProgress[a.id]?.status === 'em-andamento'),
    );
    if (inProgress) return inProgress.category;
    const incomplete = disciplines.find(({ items }) =>
      items.some((a) => readingProgress[a.id]?.status !== 'concluida'),
    );
    return incomplete?.category || disciplines[0]?.category || '';
  }, [disciplines, readingProgress]);

  const [selected, setSelected] = useState<string | null>(null);
  const activeCategory =
    selected && disciplines.some((d) => d.category === selected) ? selected : defaultDiscipline;
  const active = disciplines.find((d) => d.category === activeCategory);

  if (!active) return null;
  const steps = journeySteps(active.items, readingProgress);
  const concluded = steps.filter((s) => s.state === 'concluida').length;

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Mapa de jornada">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <MapIcon className="h-4 w-4 text-primary" /> Mapa de jornada
        </h2>
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Disciplina
          <select
            value={activeCategory}
            onChange={(e) => setSelected(e.target.value)}
            className="min-w-0 w-full max-w-[min(220px,calc(100vw-7rem))] rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Escolher disciplina do mapa de jornada"
          >
            {disciplines.map(({ category }) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {concluded} de {steps.length} apostilas concluídas em {activeCategory}. O mapa mostra o
        caminho — nenhuma apostila fica travada.
      </p>

      <ol className="mt-4">
        {steps.map((step, index) => (
          <li key={step.id} className="relative flex gap-3 pb-4 last:pb-0">
            {index < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-7 h-[calc(100%-24px)] w-px ${
                  step.state === 'concluida' ? 'bg-primary/50' : 'bg-border'
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                step.state === 'concluida'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : step.state === 'atual'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground'
              }`}
            >
              {step.state === 'concluida' ? (
                <Check className="h-3.5 w-3.5" />
              ) : step.state === 'atual' ? (
                <CircleDot className="h-3.5 w-3.5" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
            </span>
            <button
              type="button"
              onClick={() => navigateWithViewTransition(navigate, `/reader/${step.id}`)}
              className="min-w-0 flex-1 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Abrir apostila ${step.title} (${STATE_LABEL[step.state]})`}
            >
              <span className={`block truncate text-sm ${step.state === 'atual' ? 'font-semibold' : ''}`}>
                {step.title}
              </span>
              <span className="block text-xs text-muted-foreground">{STATE_LABEL[step.state]}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
