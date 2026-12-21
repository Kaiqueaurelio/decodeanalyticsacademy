import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Reveal, RevealStagger } from '@/components/Reveal';
import { cn } from '@/lib/utils';
import {
  Star,
  Quote,
  MessageSquareQuote,
  ArrowRight,
} from 'lucide-react';

interface Testimonial {
  id: string;
  user_id: string;
  content: string;
  rating: number;
  course: string | null;
  semester: number | null;
  created_at: string;
  profile?: { full_name: string };
}




const getInitials = (name: string) => {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'AL';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
};

const displayName = (name: string) => {
  const trimmed = (name || '').trim();
  return trimmed || 'Aluno';
};

const formatRole = (course: string | null, semester: number | null) => {
  if (!course && !semester) return 'Aluno · Decode Analytics';
  const c = course === 'OUTRO' ? 'Aluno' : `Aluno de ${course || ''}`.trim();
  const s = semester ? ` · ${semester}º sem.` : '';
  return `${c}${s}`;
};

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5" aria-label={`Avaliação ${rating} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            'h-3.5 w-3.5 transition-colors duration-200',
            n <= rating ? 'fill-primary text-primary' : 'fill-transparent text-muted-foreground/40'
          )}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

function TestimonialCard({ testimonial, index }: { testimonial: Testimonial; index: number }) {
  const name = displayName(testimonial.profile?.full_name || '');
  const initials = getInitials(testimonial.profile?.full_name || '');

  return (
    <Reveal delay={index * 80}>
      <Card
        className={cn(
          'group h-full bg-card',
          'border-border/50 transition-all duration-200',
          'hover:border-primary/25 hover:bg-card hover:shadow-[0_6px_20px_-6px_hsl(var(--foreground)/0.06)]',
          'focus-within:border-primary/30 focus-within:ring-1 focus-within:ring-primary/15'
        )}
      >
        <CardContent className="flex h-full flex-col p-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <Avatar className="h-11 w-11 border border-border/60 bg-secondary text-secondary-foreground transition-colors duration-200 group-hover:border-primary/30">
              <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {formatRole(testimonial.course, testimonial.semester)}
              </p>
            </div>
          </div>

          {/* Quote */}
          <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">
            "{testimonial.content}"
          </blockquote>

          {/* Rating */}
          <div className="mt-4 pt-3 border-t border-border/30">
            <StarRating rating={testimonial.rating} />
          </div>
        </CardContent>
      </Card>
    </Reveal>
  );
}

function TestimonialsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <Card key={i} className="h-56 animate-pulse bg-card/40 border-border/30" />
      ))}
    </div>
  );
}

export function TestimonialsSection() {
  const [items, setItems] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  // Erro de carga nao e "nenhum depoimento": estados separados.
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { data, error } = await supabase
          .from('testimonials')
          .select('*')
          .eq('approved', true)
          .order('created_at', { ascending: false })
          .limit(9);
        if (error) throw error;

        const list = data || [];
        if (list.length) {
          const userIds = [...new Set(list.map((t) => t.user_id))];
          const { data: profiles } = await supabase
            .from('profiles')
            .select('user_id, full_name')
            .in('user_id', userIds);
          const map = new Map((profiles || []).map((p) => [p.user_id, p]));
          if (!cancelled) {
            const finalItems = list.map((t) => ({
              ...t,
              profile: map.get(t.user_id) || { full_name: '' },
            }));
            
            setItems(finalItems);
          }
        } else if (!cancelled) {
          setItems([]);
        }
      } catch (err) {
        console.error('Failed to load testimonials:', err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="depoimentos" className="relative overflow-hidden py-12 md:py-16">
      {/* Subtle background texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, hsl(var(--foreground)) 1px, transparent 0)`,
          backgroundSize: '32px 32px',
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        {/* Section header */}
        <Reveal className="mb-10 text-center">
          <p className="text-[11px] font-mono-label uppercase tracking-[0.22em] text-primary">
            Depoimentos de alunos
          </p>
          <h2 className="mt-3 font-display text-3xl leading-[1.1] text-foreground sm:text-4xl md:text-5xl">
            O que os alunos <span className="text-primary">contam</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Relatos enviados por alunos da plataforma e aprovados para publicação.
          </p>
        </Reveal>

        {/* Testimonials */}
        <div>
          <Reveal delay={80}>
            <div className="mb-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  <Quote className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Depoimentos</h3>
              </div>
              {!loading && items.length > 0 && (
                <Badge variant="secondary" className="hidden sm:inline-flex text-[10px]">
                  {items.length} avaliações
                </Badge>
              )}
            </div>
          </Reveal>

          {loading ? (
            <TestimonialsSkeleton />
          ) : loadError ? (
            <Reveal>
              <Card className="border-border/50 bg-card/40 p-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  Não foi possível carregar os depoimentos agora.
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Recarregue a página para tentar de novo.
                </p>
                <Button variant="outline" className="mt-5" onClick={() => window.location.reload()}>
                  Tentar de novo
                </Button>
              </Card>
            </Reveal>
          ) : items.length === 0 ? (
            <Reveal>
              <Card className="border-dashed border-border/60 bg-card/40 p-8 text-center sm:p-10">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <MessageSquareQuote className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Ainda não há depoimentos aprovados por aqui
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Preferimos mostrar este espaço vazio a inventar relatos. Seja a primeira
                  pessoa a contar como a Academy está ajudando nos seus estudos: crie sua
                  conta, estude um pouco e deixe seu depoimento no seu perfil. Ele aparece
                  aqui depois de aprovado.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <Button asChild>
                    <Link to="/login">
                      Criar conta e começar
                      <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/profile">Já sou aluno: deixar depoimento</Link>
                  </Button>
                </div>
              </Card>
            </Reveal>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((t, i) => (
                <TestimonialCard key={t.id} testimonial={t} index={i} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
