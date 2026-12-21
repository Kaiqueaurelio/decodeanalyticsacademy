import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Watermark } from '@/components/Watermark';
import { AdBanner } from '@/components/AdBanner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { ArrowLeft, BarChart3, CheckCircle2, ExternalLink, GraduationCap, Info, Loader2, PlusCircle, Wand2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { iconFor } from '@/lib/free-course-icons';
import { fixKnownAccents } from '@/lib/content-formatting';
import { withValidatedCourseLink } from '@/lib/free-courses-validated';

type Course = {
  id: string;
  title: string;
  provider: string;
  area: string;
  description: string;
  workload: string;
  validity_note: string;
  link_url: string;
  status: 'available' | 'soon';
  featured: boolean;
  tags: string[];
  icon_key: string;
};

/** Link real = URL http(s) de verdade. '#' / vazio / placeholder não habilita. */
export function courseHasRealLink(linkUrl: string | null | undefined): boolean {
  const link = (linkUrl || '').trim();
  if (!link || link === '#') return false;
  try {
    const url = new URL(link);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
  } catch {
    return false;
  }
}

/**
 * Se o dado já tem link real, o curso abre — mesmo que o status ainda esteja
 * 'soon' no cadastro (era isso que deixava os 6 cursos desabilitados).
 * Sem link real, o estado é honesto: "sem link validado", sem selo "Em breve".
 */
export function courseIsReady(course: { link_url?: string | null; status?: string | null }): boolean {
  return courseHasRealLink(course.link_url);
}

export default function CoursesPage() {
  const navigate = useNavigate();
  const [selectedArea, setSelectedArea] = useState('Todos');
  const [rows, setRows] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setLoadError(false);
      const { data, error } = await supabase
        .from('free_courses')
        .select('id,title,provider,area,description,workload,validity_note,link_url,status,featured,tags,icon_key')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });
      if (error) {
        // Falha de consulta não é "nenhum curso": mostra erro com nova tentativa.
        setLoadError(true);
        setRows([]);
        setLoading(false);
        return;
      }
      const all = ((data as unknown as Course[]) || []).map((c) => withValidatedCourseLink(c, courseHasRealLink));
      const seen = new Set<string>();
      setRows(all.filter((c) => {
        const key = `${(c.title || '').trim().toLowerCase()}|${(c.provider || '').trim().toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }));
      setLoading(false);
    })();
  }, [reloadKey]);

  const areas = useMemo(() => ['Todos', ...Array.from(new Set(rows.map((r) => r.area)))], [rows]);
  const courses = useMemo(() => selectedArea === 'Todos' ? rows : rows.filter((c) => c.area === selectedArea), [rows, selectedArea]);
  const readyCount = rows.filter((c) => courseIsReady(c)).length;
  const stats = [
    { label: 'Cursos com link ativo', value: readyCount, icon: GraduationCap },
    { label: 'No catálogo (em validação)', value: rows.length - readyCount, icon: Wand2 },
    { label: 'Áreas cobertas', value: Math.max(0, areas.length - 1), icon: BarChart3 },
  ];

  return (
    <div className="min-h-dvh bg-background relative selection:bg-primary/20">
      <Watermark />

      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-20 pt-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')} className="gap-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar
          </Button>
          <Badge variant="secondary" className="h-7 gap-1.5 px-3 text-[11px]">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> {loading ? 'Carregando catálogo…' : loadError ? 'Catálogo indisponível agora' : readyCount > 0 ? `${readyCount} com link ativo` : 'Catálogo em validação'}
          </Badge>
        </div>

        <section className="mb-6 overflow-hidden rounded-2xl border border-border bg-card/80 p-5 shadow-sm sm:p-6">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
                <GraduationCap className="h-3.5 w-3.5" /> Cursos gratuitos externos
              </div>
              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
                Cursos gratuitos para horas complementares e reforço acadêmico
              </h1>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                Trilhas gratuitas de parceiros externos. Só abrimos o botão quando o link oficial está validado; os demais ficam marcados como sem link validado, sem promessa de abertura.
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p className="text-xs leading-5 text-muted-foreground">
                  Antes de divulgar como válido, confirme carga horária, certificado e regra atual da faculdade.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <Card key={stat.label} className="rounded-xl border-border/70 bg-card/70 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <stat.icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-bold leading-none">{loading || loadError ? '…' : stat.value}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{stat.label}</div>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
          {areas.map((area) => (
            <Button
              key={area}
              type="button"
              size="sm"
              variant={selectedArea === area ? 'default' : 'outline'}
              className="h-8 shrink-0 rounded-full px-4 text-xs"
              onClick={() => setSelectedArea(area)}
            >
              {fixKnownAccents(area)}
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando cursos...
          </div>
        ) : loadError ? (
          <div className="py-16 text-center text-muted-foreground">
            <GraduationCap className="h-10 w-10 mx-auto mb-3 opacity-30" strokeWidth={1.5} />
            <p className="text-sm">Não foi possível carregar os cursos agora. Isso não quer dizer que não haja cursos — tente de novo.</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => setReloadKey((k) => k + 1)}>
              Tentar novamente
            </Button>
          </div>
        ) : courses.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <GraduationCap className="h-10 w-10 mx-auto mb-3 opacity-30" strokeWidth={1.5} />
            <p className="text-sm">Nenhum curso nesta área no momento.</p>
          </div>
        ) : (
          <section className="grid gap-3 sm:gap-4 lg:grid-cols-2">
            {courses.map((course) => {
              const Icon = iconFor(course.icon_key);
              const isReady = courseIsReady(course);
              return (
                <article key={course.id} className="rounded-2xl border border-border bg-card/80 p-3 shadow-sm transition-colors hover:border-primary/30 sm:p-5">
                  <div className="flex gap-3 sm:gap-4">
                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2.5 sm:space-y-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="h-5 rounded-full px-2 text-[10px]">{fixKnownAccents(course.area)}</Badge>
                          {course.featured && <Badge className="h-5 rounded-full px-2 text-[10px]">Destaque</Badge>}
                          <Badge variant={isReady ? 'secondary' : 'outline'} className={cn('h-5 rounded-full px-2 text-[10px]', !isReady && 'text-muted-foreground')}>
                            {isReady ? 'Link ativo' : 'Sem link validado'}
                          </Badge>
                        </div>
                        <h2 className="text-sm font-bold leading-snug text-foreground sm:text-lg">{fixKnownAccents(course.title)}</h2>
                        <p className="text-[11px] sm:text-xs font-medium text-primary/90">{course.provider}</p>
                      </div>
                      <p className="text-xs sm:text-sm leading-5 sm:leading-6 text-muted-foreground line-clamp-3 sm:line-clamp-none">{course.description}</p>
                      <div className="grid grid-cols-2 gap-2 text-[11px] sm:text-xs text-muted-foreground">
                        <div className="rounded-lg bg-muted/30 px-2.5 py-1.5">
                          <span className="font-semibold text-foreground">Carga:</span> {course.workload || '—'}
                        </div>
                        <div className="rounded-lg bg-muted/30 px-2.5 py-1.5">
                          <span className="font-semibold text-foreground">Cert.:</span> {isReady ? 'confirmar no site do curso' : '—'}
                        </div>
                      </div>
                      {course.validity_note && !/substituir|TODO|interno/i.test(course.validity_note) && (
                        <div className="hidden sm:block rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs leading-5 text-muted-foreground">
                          {course.validity_note}
                        </div>
                      )}
                      {course.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {course.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{tag}</span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {isReady ? (
                          <Button
                            size="sm"
                            className="h-8 gap-1.5 text-xs flex-1 sm:flex-none"
                            onClick={() => window.open(course.link_url.trim(), '_blank', 'noopener,noreferrer')}
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Abrir curso
                          </Button>
                        ) : (
                          <span className="text-[11px] leading-5 text-muted-foreground">
                            Ainda sem link oficial validado — por isso não há botão de abrir. Quando o link for conferido, ele aparece aqui.
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <div className="mt-8">
          <AdBanner position="inline" />
        </div>
      </main>
    </div>
  );
}
