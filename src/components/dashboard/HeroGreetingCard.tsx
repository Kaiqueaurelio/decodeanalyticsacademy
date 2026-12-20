import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Trophy, Target, Zap, PenLine, ArrowRight, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface HeroGreetingCardProps {
  name: string;
  overallProgress: number;
  totalApostilas: number;
  totalAnswered: number;
  loading?: boolean;
}

export function HeroGreetingCard({ name, overallProgress, totalApostilas, totalAnswered, loading = false }: HeroGreetingCardProps) {
  const navigate = useNavigate();
  const firstName = loading ? 'Carregando…' : name.trim().split(' ')[0] || 'estudante';
  const hour = new Date().getHours();
  
  const greeting = useMemo(() => {
    if (hour < 5) return 'Boa noite';
    if (hour < 12) return 'Bom dia';
    if (hour < 18) return 'Boa tarde';
    return 'Boa noite';
  }, [hour]);

  const motivation = useMemo(() => {
    if (overallProgress > 80) return "Você já passou da maior parte. Falta pouco pra fechar.";
    if (overallProgress > 50) return "Você está num ritmo bom. Bora pro próximo assunto?";
    if (totalAnswered > 0) return "Bom te ver de volta. Continua de onde parou.";
    return "Que tal começar com uma apostila ou um exercício rápido?";
  }, [overallProgress, totalAnswered]);

  const dailyFocus = overallProgress === 0
    ? 'Começar com 1 exercício'
    : overallProgress < 60
      ? 'Avançar mais 10%'
      : 'Consolidar o ritmo';
  const nextStep = totalAnswered === 0
    ? 'Resolver seu primeiro exercício'
    : overallProgress < 40
      ? 'Ler uma apostila'
      : 'Revisar seus erros';

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card text-card-foreground p-6 sm:p-8">
      {/* Background patterns and glows */}
      
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-4 max-w-xl">
          <p className="text-xs font-medium text-muted-foreground">Seus estudos</p>
          
          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              {greeting}, {firstName}!
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base max-w-md leading-relaxed">
              {motivation}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="flex items-center gap-2 bg-muted/30 px-3 py-2 rounded-xl border border-border/40">
              <Zap className="h-4 w-4 text-warning fill-warning/20" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none">Meta Diária</span>
                <span className="text-xs font-bold text-foreground">{dailyFocus}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-muted/30 px-3 py-2 rounded-xl border border-border/40">
              <Target className="h-4 w-4 text-primary" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none">Próxima Aula</span>
                <span className="text-xs font-bold text-foreground">{nextStep}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => document.getElementById('minhas-disciplinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2.5 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <PenLine className="h-3.5 w-3.5" />
              Abrir trilha de estudo
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/ella')}
              className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <MessageCircle className="h-3.5 w-3.5 text-accent" />
              Falar com Ella
            </button>
          </div>
        </div>

        <div className="flex flex-row md:flex-col gap-4">
          <Card className="flex flex-col items-center justify-center p-4 bg-muted/20 border-primary/20 min-w-[120px] rounded-lg shadow-none">
            <Trophy className="h-6 w-6 text-primary mb-2" />
            <span className="text-2xl font-bold text-foreground">{loading ? '…' : `${overallProgress}%`}</span>
            <span className="text-[10px] font-bold text-muted-foreground uppercase">Concluído</span>
          </Card>
          <Card className="flex flex-col items-center justify-center p-4 bg-muted/20 border-accent/20 min-w-[120px] rounded-lg shadow-none">
            <PenLine className="h-6 w-6 text-accent mb-2" />
            <span className="text-2xl font-bold text-foreground">{loading ? '…' : totalAnswered}</span>
            <span className="text-[10px] font-bold text-muted-foreground uppercase">Exercícios</span>
          </Card>
        </div>
      </div>
    </div>
  );
}
