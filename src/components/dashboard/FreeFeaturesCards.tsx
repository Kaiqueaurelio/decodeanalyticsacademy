import { useEffect, useState } from 'react';
import { Award, CalendarDays, Lock } from 'lucide-react';
import { examPlan, milestones } from '@/lib/free-features';
import { milestoneShareText } from '@/lib/gamificacao';
import { ShareAchievementButton } from './ShareAchievementButton';
import { Input } from '@/components/ui/input';

const KEY = 'decode_exam_date';

export function ExamPlanCard({ total, completed }: { total: number; completed: number }) {
  const [date, setDate] = useState(() => localStorage.getItem(KEY) || '');
  useEffect(() => { if (date) localStorage.setItem(KEY, date); }, [date]);
  const plan = date ? examPlan(date, total, completed) : null;
  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Plano de estudos por data de prova">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4 text-primary" /> Plano até a prova</h2>
      <label className="mt-3 block text-xs text-muted-foreground">Data da prova
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
      </label>
      {plan && (
        <p className="mt-3 text-sm text-muted-foreground">
          {plan.remaining === 0
            ? 'Todas as apostilas concluídas. Boa prova!'
            : plan.overdue
              ? `A data passou e restam ${plan.remaining} apostilas. Escolhe uma nova data pra reorganizar.`
              : `Faltam ${plan.daysLeft} dias e ${plan.remaining} apostilas: cerca de ${plan.perDay} por dia pra chegar lá.`}
        </p>
      )}
    </section>
  );
}

export function MilestonesCard({ answered, completed, started }: { answered: number; completed: number; started: number }) {
  const items = milestones({ answered, completed, started });
  const unlocked = items.filter((i) => i.unlocked).length;
  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Conquistas">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Award className="h-4 w-4 text-primary" /> Conquistas · {unlocked} de {items.length}</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${item.unlocked ? 'border-primary/30 bg-primary/5' : 'border-border text-muted-foreground'}`}>
            {item.unlocked ? <Award className="h-4 w-4 shrink-0 text-primary" /> : <Lock className="h-4 w-4 shrink-0" />}
            <span className="min-w-0 flex-1 break-words">{item.label}</span>
            <span className="text-xs">{Math.min(item.value, item.goal)}/{item.goal}</span>
            {item.unlocked && (
              <ShareAchievementButton
                initialText={milestoneShareText(item.label)}
                label={`Compartilhar conquista ${item.label}`}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
