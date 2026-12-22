import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Calendar, MapPin, Clock, Users, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { reviewDueCounts, studyAgendaItems, todayIsoInSaoPaulo, addDaysIso, isUpcomingEvent, type SimuladoAgendaState } from '@/lib/agenda-estudos';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';

interface Event {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_time: string | null;
  event_type: string;
  subject: string | null;
}

export default function EventsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<{ today: number; tomorrow: number }>({ today: 0, tomorrow: 0 });
  // null = estado do simulado ainda desconhecido (não afirmar nada).
  const [simulado, setSimulado] = useState<SimuladoAgendaState | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    async function loadEvents() {
      // Data local (America/Sao_Paulo): em UTC o evento de hoje sumia a noite.
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .order('event_date', { ascending: true })
        .gte('event_date', today);

      if (error) {
        setLoadError(true);
      } else if (data) {
        // Deduplica reimportacoes do mesmo cronograma na exibicao e
        // esconde evento de hoje cujo horario ja passou (America/Sao_Paulo).
        const seen = new Set<string>();
        setEvents((data as Event[]).filter((e) => isUpcomingEvent(e.event_date, e.event_time)).filter((e) => {
          const key = [e.title.trim().toLowerCase(), e.event_date, e.event_time || '', e.event_type, (e.subject || '').trim().toLowerCase()].join('|');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }));
      }
      setLoading(false);
    }
    loadEvents();
  }, []);

  // Revisões reais de flashcards para a agenda automática.
  useEffect(() => {
    if (!user) return;
    let active = true;
    supabase
      .from('flashcards')
      .select('next_review')
      .eq('user_id', user.id)
      .not('front', 'ilike', '[Teste%')
      .then(({ data, error }) => {
        if (!active || error) return;
        setReviews(reviewDueCounts((data || []).map((c) => c.next_review)));
      });
    return () => { active = false; };
  }, [user]);

  // Simulado na janela rolante de 7 dias (mesma regra do card do
  // dashboard): ultimo criado nos ultimos 7 dias, sem data fixa.
  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const { data, error } = await supabase
        .from('weekly_simulados')
        .select('id, status, total_questions, score')
        .eq('user_id', user.id)
        .gte('created_at', weekAgo.toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!active || error) return;
      if (!data) { setSimulado({ kind: 'none' }); return; }
      if (data.status === 'finished') {
        setSimulado({ kind: 'finished', score: Number(data.score) });
        return;
      }
      const { count } = await supabase
        .from('weekly_simulado_answers')
        .select('id', { count: 'exact', head: true })
        .eq('simulado_id', data.id)
        .not('selected_answer', 'is', null);
      if (active) setSimulado({ kind: 'in_progress', answered: count || 0, total: data.total_questions });
    })();
    return () => { active = false; };
  }, [user]);

  const agendaItems = studyAgendaItems({
    reviewsDueToday: reviews.today,
    reviewsDueTomorrow: reviews.tomorrow,
    simulado,
  });
  const todayIso = todayIsoInSaoPaulo();
  const tomorrowIso = addDaysIso(todayIso, 1);
  const agendaDayLabel = (iso: string) => {
    if (iso === todayIso) return 'Hoje';
    if (iso === tomorrowIso) return 'Amanhã';
    return format(new Date(iso + 'T12:00:00'), "EEEE, dd 'de' MMMM", { locale: ptBR });
  };
  // Data do evento cadastrado: dia relativo + dia/mes (e ano, se nao
  // for o ano atual em SP) para nao confundir evento distante.
  const eventDateLabel = (event: Event) => {
    const sameYear = event.event_date.slice(0, 4) === todayIso.slice(0, 4);
    const base = format(
      new Date(event.event_date + 'T12:00:00'),
      sameYear ? "dd 'de' MMMM" : "dd 'de' MMMM 'de' yyyy",
      { locale: ptBR },
    );
    const relative = event.event_date === todayIso ? 'Hoje · ' : event.event_date === tomorrowIso ? 'Amanhã · ' : '';
    return `${relative}${base}${event.event_time ? ` às ${event.event_time.slice(0, 5)}` : ''}`;
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      prova: 'Prova',
      trabalho: 'Trabalho',
      atividade: 'Atividade',
      seminario: 'Seminário',
      entrega: 'Entrega',
      aula: 'Aula',
      palestra: 'Palestra',
      hackaton: 'Hackaton'
    };
    return labels[type] || type;
  };

  const getTypeStyle = (type: string) => {
    switch (type) {
      case 'palestra': return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20';
      case 'hackaton': return 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20';
      case 'prova': return 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20';
      default: return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20';
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground p-6 lg:p-8 space-y-8 animate-in fade-in duration-500">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold tracking-tight text-foreground flex items-center gap-3">
              <Calendar className="h-10 w-10 text-primary" />
              Agenda de estudos
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl">
              Seus compromissos de estudo da semana e os eventos e prazos cadastrados pela Academy.
            </p>
          </div>
        </header>

        <section aria-label="Compromissos de estudo" className="mb-10">
          <h2 className="text-lg font-semibold mb-3">Sua semana</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agendaItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-primary">{item.dateLabel || agendaDayLabel(item.date)}</p>
                <h3 className="mt-1 font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate(item.actionHref)}>
                  {item.actionLabel}
                </Button>
              </div>
            ))}
          </div>
        </section>

        <h2 className="text-lg font-semibold mb-3">Eventos e prazos cadastrados</h2>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-[280px] rounded-3xl bg-card/20 animate-pulse border border-border/50" />
            ))}
          </div>
        ) : loadError ? (
          <div className="text-center py-24 rounded-[2.5rem] border-2 border-dashed border-border/50 bg-card/10">
            <Calendar className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-foreground">Não foi possível carregar os eventos</h3>
            <p className="text-muted-foreground mt-2">Sua agenda de estudos acima continua valendo.</p>
            <Button variant="outline" className="mt-5" onClick={() => window.location.reload()}>
              Tentar novamente
            </Button>
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-16 px-6 rounded-[2.5rem] border-2 border-dashed border-border/50 bg-card/10">
            <Calendar className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-foreground">Nenhum evento ou prazo cadastrado</h3>
            <p className="text-muted-foreground mt-2 max-w-xl mx-auto">Quando a Academy cadastrar prova, palestra ou prazo, ele aparece aqui. Enquanto isso, sua semana acima já tem o que fazer — comece por onde preferir:</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => navigate('/flashcards')}>Revisar flashcards</Button>
              <Button variant="outline" onClick={() => navigate('/simulado')}>Fazer o simulado</Button>
              <Button variant="outline" onClick={() => navigate('/exercicios')}>Fazer exercícios</Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <Card key={event.id} className="group relative overflow-hidden bg-card/30 backdrop-blur-md border-border/50 hover:border-primary/40 transition-all duration-500 rounded-[2rem]">
                <div className="absolute top-0 right-0 p-4">
                  <Badge variant="outline" className={`capitalize font-bold tracking-wider text-[10px] ${getTypeStyle(event.event_type)}`}>
                    {getTypeLabel(event.event_type)}
                  </Badge>
                </div>
                
                <CardHeader className="pt-8">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-mono text-xs mb-2">
                      <Clock className="h-3 w-3" />
                      {eventDateLabel(event)}
                    </div>
                    <CardTitle className="text-xl font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                      {event.title}
                    </CardTitle>
                  </div>
                </CardHeader>

                <CardContent className="space-y-6">
                  {event.description && (
                    <p className={`text-sm text-muted-foreground leading-relaxed italic ${expandedId === event.id ? '' : 'line-clamp-3'}`}>
                      "{event.description}"
                    </p>
                  )}

                  <div className="flex flex-col gap-3 pt-4 border-t border-border/30">
                    {event.subject && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        {event.subject}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" />
                      Aberto a todos os alunos
                    </div>
                  </div>

                  <button
                    onClick={() => setExpandedId(expandedId === event.id ? null : event.id)}
                    aria-expanded={expandedId === event.id}
                    aria-label={`${expandedId === event.id ? 'Ocultar detalhes de' : 'Ver detalhes de'} ${event.title}`}
                    className="w-full mt-2 py-3 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground font-bold rounded-2xl transition-all duration-300 flex items-center justify-center gap-2 group/btn border border-primary/20">
                    {expandedId === event.id ? 'Ocultar detalhes' : 'Detalhes do Evento'}
                    <ExternalLink className="h-4 w-4 transform group-hover/btn:translate-x-1 group-hover/btn:-translate-y-1 transition-transform" />
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
