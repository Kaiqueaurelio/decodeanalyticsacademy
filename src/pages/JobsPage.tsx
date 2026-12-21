import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { AppHeader } from '@/components/AppHeader';
import { StudentAppShell } from '@/components/dashboard/StudentAppShell';
import { Watermark } from '@/components/Watermark';
import { AdBanner } from '@/components/AdBanner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { BriefcaseBusiness, Building2, CheckCircle2, ExternalLink, Filter, Globe2, Loader2, Mail, MapPin, Search, Sparkles, WalletCards } from 'lucide-react';

type JobType = 'job' | 'internship' | 'freelance';
type TimeFilter = 'all' | 'morning' | 'afternoon' | 'night';
type Job = {
  id: string;
  title: string;
  company_name: string;
  company_logo_url: string | null;
  description: string;
  requirements: string | null;
  location: string | null;
  type: JobType;
  salary_range: string | null;
  application_link: string | null;
  is_active: boolean;
  published_at: string | null;
  application_email: string | null;
  application_method: string | null;
  application_instructions: string | null;
  openings_count: number | null;
  candidates_count: number | null;
};

const JOB_TYPE_LABELS: Record<JobType, string> = {
  job: 'Emprego',
  internship: 'Estágio',
  freelance: 'Freelance',
};

function normalizeJobText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Tipo efetivo da vaga. O importador antigo gravava tudo que não era estágio
 * como 'job' — inclusive freelance — então o filtro Freelance vinha vazio
 * mesmo com vaga freelance anunciada no texto. O mapeamento lê o texto
 * quando o tipo gravado é genérico, e normaliza sinônimos do campo type.
 */
export function effectiveJobType(job: Pick<Job, 'type' | 'title' | 'description' | 'requirements'>): JobType {
  const raw = normalizeJobText(String(job.type || '')).trim();
  if (['freelance', 'freela', 'freelancer', 'autonomo', 'autonoma'].includes(raw)) return 'freelance';
  if (['internship', 'estagio', 'estagiario', 'estagiaria'].includes(raw)) return 'internship';
  const text = normalizeJobText(`${job.title} ${job.description} ${job.requirements || ''}`);
  if (/\bfreelanc\w*\b|\bfreela\b|trabalho autonomo|profissional autonomo|por projeto\b/.test(text)) return 'freelance';
  if (/\bestagio\b|\bestagiari[oa]\b/.test(normalizeJobText(job.title))) return 'internship';
  return 'job';
}

export function getJobTimePeriods(job: Pick<Job, 'title' | 'description' | 'requirements'>): TimeFilter[] {
  let text = normalizeJobText(`${job.title} ${job.description} ${job.requirements || ''}`);
  // "faculdade/curso/aulas noturnas" é a rotina do aluno, não o turno da vaga.
  text = text
    .replace(/(faculdade|curso|aulas?|graduacao|estudos?)\s+(no\s+)?(periodo\s+)?(noturn\w*|da noite)/g, ' ')
    .replace(/(periodo\s+)?noturn\w*\s+(da|do|na|no)\s+(faculdade|curso)/g, ' ');
  const periods = new Set<TimeFilter>();
  if (/\bmanha\b|matutin\w*|primeiro turno|1[ºo]?\s*turno/.test(text)) periods.add('morning');
  if (/\btarde\b|vespertin\w*/.test(text)) periods.add('afternoon');
  // Segundo turno no Brasil costuma ir da tarde até ~22h: entra nos dois.
  if (/segundo turno|2[ºo]?\s*turno/.test(text)) { periods.add('afternoon'); periods.add('night'); }
  if (/\bnoite\b|noturn\w*|terceiro turno|3[ºo]?\s*turno|\bmadrugada\b/.test(text)) periods.add('night');

  const addInterval = (start: number, end: number) => {
    if (start > 23 || end > 24) return;
    const segments: Array<[number, number]> = end > start ? [[start, end]] : [[start, 24], [0, end]];
    for (const [a, b] of segments) {
      if (a < 12 && b > 0) periods.add('morning');
      if (a < 18 && b > 12) periods.add('afternoon');
      if (b > 18) periods.add('night');
    }
  };

  // Faixas: "9h às 18h", "18:00-23:00", "18 horas até 23 horas", "das 14 às 22"
  const rangeRegex = /(\d{1,2})(?:[:h](\d{2})?|\s*horas?)?\s*(?:as|a|-|–|ate)\s*(\d{1,2})(?:[:h](\d{2})?|\s*horas?)?/g;
  for (const match of text.matchAll(rangeRegex)) {
    const start = Number(match[1]) + Number(match[2] || 0) / 60;
    const end = Number(match[3]) + Number(match[4] || 0) / 60;
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    // Evita casar anos/quantidades ("2026 a 2027" já cai no >23; "6 a 8 horas" é carga, não turno)
    if (/^\s*(horas?\s+)?(semanais|diarias|por\s|anos|meses|dias|vagas)/.test(text.slice((match.index ?? 0) + match[0].length))) continue;
    addInterval(start, end);
  }
  // Horário único de início/fim: "início às 19h", "a partir das 18h", "até às 23h"
  const singleRegex = /(inicio|comeca|comecando|a partir|entrada|das|ate)\s*(?:as|das)?\s*(\d{1,2})(?:[:h](\d{2})?|\s*horas?)\b/g;
  for (const match of text.matchAll(singleRegex)) {
    let hour = Number(match[2]) + Number(match[3] || 0) / 60;
    if (hour > 23) continue;
    if (/^\s*(semanais|diarias|por\s|anos|meses)/.test(text.slice((match.index ?? 0) + match[0].length))) continue;
    // "até às 18h" é fim de turno: o período é o de antes das 18h, não a noite.
    if (match[1] === 'ate') hour = Math.max(0, hour - 0.01);
    if (hour < 12) periods.add('morning');
    else if (hour < 18) periods.add('afternoon');
    else periods.add('night');
  }
  return [...periods];
}

function formatPublishedAt(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('pt-BR');
}

function isValidApplicationUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function JobsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | JobType>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [selected, setSelected] = useState<Job | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const publicFields = 'id,title,company_name,company_logo_url,description,requirements,location,type,salary_range,is_active,published_at';
      const authenticatedFields = `${publicFields},application_link,application_email,application_method,application_instructions,openings_count,candidates_count`;
      const result = user
        ? await (supabase as any)
            .from('jobs')
            .select(authenticatedFields)
            .eq('is_active', true)
            .order('published_at', { ascending: false })
        : await (supabase as any).rpc('get_public_jobs');

      if (cancelled) return;
      if (result.error) {
        console.error('[JobsPage] Erro ao carregar vagas:', result.error);
        setJobs([]);
      } else {
        const rows = (result.data || []) as Job[];
        setJobs(user ? rows : rows.map((job) => ({ ...job, application_link: null })));
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) setSelected(null);
  }, [user]);

  useEffect(() => { setVisibleCount(12); }, [query, typeFilter, timeFilter]);

  const dedupedJobs = useMemo(() => {
    const seen = new Set<string>();
    return jobs.filter((job) => {
      const dedupeKey = `${job.title.trim().toLowerCase()}|${job.company_name.trim().toLowerCase()}|${(job.application_link || '').trim().toLowerCase()}`;
      if (seen.has(dedupeKey)) return false;
      seen.add(dedupeKey);
      return true;
    });
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return dedupedJobs.filter((job) => {
      const searchable = `${job.title} ${job.company_name} ${job.description} ${job.requirements || ''} ${job.location || ''}`.toLowerCase();
      const matchesType = typeFilter === 'all' || effectiveJobType(job) === typeFilter;
      const matchesTime = timeFilter === 'all' || getJobTimePeriods(job).includes(timeFilter);
      return (!normalizedQuery || searchable.includes(normalizedQuery)) && matchesType && matchesTime;
    });
  }, [dedupedJobs, query, typeFilter, timeFilter]);

  const requireLogin = (action: 'details' | 'application') => {
    toast.info(action === 'details' ? 'Entre para ver os detalhes completos' : 'Entre para se candidatar', {
      description: 'As oportunidades ficam públicas; a autenticação é necessária para continuar.',
      action: {
        label: 'Entrar',
        onClick: () => navigate('/login', { state: { from: '/vagas', intendedAction: action } }),
      },
    });
  };

  const openEmailApplication = (job: Job) => {
    if (!user) {
      requireLogin('application');
      return;
    }
    if (!job.application_email) {
      toast.error('Esta vaga não possui candidatura por e-mail informada.');
      return;
    }
    const subject = encodeURIComponent(`Candidatura - ${job.title}`);
    window.location.href = `mailto:${job.application_email}?subject=${subject}`;
  };

  const openApplication = (job: Job) => {
    if (!user) {
      requireLogin('application');
      return;
    }
    if (!isValidApplicationUrl(job.application_link)) {
      toast.error('Esta vaga não possui um link de candidatura válido no momento.');
      return;
    }
    window.open(job.application_link, '_blank', 'noopener,noreferrer');
  };

  const openDetails = (job: Job) => {
    if (!user) {
      requireLogin('details');
      return;
    }
    setSelected(job);
  };

  const stats = [
    { label: 'Oportunidades abertas', value: dedupedJobs.length, icon: BriefcaseBusiness },
    { label: 'Empresas divulgando', value: new Set(dedupedJobs.map((job) => job.company_name)).size, icon: Building2 },
    { label: 'Vagas de estágio', value: dedupedJobs.filter((job) => effectiveJobType(job) === 'internship').length, icon: Globe2 },
    { label: 'Candidatura por e-mail', value: dedupedJobs.filter((job) => !!job.application_email).length, icon: Mail },
  ];

  const content = (<>
      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-20 pt-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')} className="text-xs">Voltar</Button>
          <Badge variant="secondary" className="h-7 gap-1.5 px-3 text-[11px]"><CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Oportunidades profissionais</Badge>
        </div>
        <section className="mb-6 overflow-hidden rounded-2xl border border-primary/20 bg-card/80 p-5 shadow-sm sm:p-7">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"><BriefcaseBusiness className="h-3.5 w-3.5" /> Vagas para tecnologia</div>
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Encontre sua próxima oportunidade</h1>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Vagas de emprego, estágio e freelance para estudantes e profissionais de Ciência da Computação. A candidatura acontece diretamente no site oficial da empresa.</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/25 p-4"><div className="flex items-start gap-3"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p className="text-xs leading-5 text-muted-foreground">Confira os requisitos e clique em “Candidatar-se” para continuar no processo seletivo da empresa anunciante.</p></div></div>
          </div>
        </section>
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{stats.map((stat) => <Card key={stat.label} className="rounded-xl border-border/70 bg-card/70 p-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><stat.icon className="h-4 w-4" /></div><div><div className="text-xl font-bold leading-none">{loading ? '…' : stat.value}</div><div className="mt-1 text-xs text-muted-foreground">{stat.label}</div></div></div></Card>)}</div>
        <section className="mb-6 rounded-2xl border border-border/80 bg-card/70 p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Filter className="h-4 w-4 text-primary" /> Encontrar uma vaga</div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
            <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cargo, empresa, local ou requisito" className="pl-9" /></div>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as 'all' | JobType)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todos os tipos</option>{Object.entries(JOB_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <select value={timeFilter} onChange={(event) => setTimeFilter(event.target.value as TimeFilter)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Qualquer horário</option><option value="morning">🌅 Manhã</option><option value="afternoon">☀️ Tarde</option><option value="night">🌙 Noite</option></select>
          </div>
        </section>
        {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando oportunidades...</div> : filteredJobs.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-14 text-center"><BriefcaseBusiness className="mx-auto mb-3 h-10 w-10 text-primary/40" /><p className="text-sm font-medium">Nenhuma vaga encontrada</p><p className="mt-1 text-xs text-muted-foreground">Tente mudar a busca ou volte mais tarde para conferir novas oportunidades.</p></div> : <section className="grid gap-4 lg:grid-cols-2">{filteredJobs.slice(0, visibleCount).map((job) => <article key={job.id} className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm transition-colors hover:border-primary/35 sm:p-5"><div className="flex gap-3 sm:gap-4"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-12 sm:w-12">{job.company_logo_url ? <img src={job.company_logo_url} alt={job.company_name} loading="lazy" decoding="async" width="44" height="44" className="h-10 w-10 rounded-lg object-contain sm:h-11 sm:w-11" /> : <BriefcaseBusiness className="h-5 w-5" />}</div><div className="min-w-0 flex-1 space-y-3"><div className="flex flex-wrap items-center gap-1.5"><Badge variant="outline" className="h-5 rounded-full px-2 text-[10px]">{JOB_TYPE_LABELS[effectiveJobType(job)]}</Badge>{effectiveJobType(job) === 'internship' && <Badge variant="secondary" className="h-5 rounded-full px-2 text-[10px]">Entrada para estudantes</Badge>}{formatPublishedAt(job.published_at) && <Badge variant="outline" className="h-5 rounded-full px-2 text-[10px]">Publicada em {formatPublishedAt(job.published_at)}</Badge>}</div><div><h2 className="text-base font-bold leading-snug sm:text-lg">{job.title}</h2><p className="mt-1 text-xs font-medium text-primary">{job.company_name}</p></div><div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2"><span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-primary" /> {job.location || 'Remoto'}</span><span className="inline-flex items-center gap-1.5"><WalletCards className="h-3.5 w-3.5 text-primary" /> {job.salary_range || 'Salário a combinar'}</span></div><p className="line-clamp-3 text-xs leading-5 text-muted-foreground sm:text-sm">{job.description}</p><div className="flex flex-wrap items-center gap-2 pt-1">{isValidApplicationUrl(job.application_link) ? <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => openApplication(job)}><ExternalLink className="h-3.5 w-3.5" /> Candidatar-se no site</Button> : job.application_email ? <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => openEmailApplication(job)}><Mail className="h-3.5 w-3.5" /> Enviar currículo por e-mail</Button> : null}{isValidApplicationUrl(job.application_link) && job.application_email && <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => openEmailApplication(job)}><Mail className="h-3.5 w-3.5" /> Ou enviar por e-mail</Button>}<Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => openDetails(job)}>Saiba mais</Button></div></div></div></article>)}</section>}{!loading && filteredJobs.length > visibleCount && <div className="mt-6 text-center"><Button variant="outline" onClick={() => setVisibleCount((count) => count + 12)}>Mostrar mais vagas ({filteredJobs.length - visibleCount} restantes)</Button></div>}
        <div className="mt-8"><AdBanner position="inline" /></div>
      </main>
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}><DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">{selected && <><DialogHeader><DialogTitle className="pr-6 text-xl">{selected.title}</DialogTitle><p className="text-sm text-primary">{selected.company_name} · {selected.location || 'Remoto'}</p></DialogHeader><div className="space-y-5 text-sm"><div className="flex flex-wrap gap-2"><Badge variant="outline">{JOB_TYPE_LABELS[effectiveJobType(selected)]}</Badge><Badge variant="outline">{selected.salary_range || 'Salário a combinar'}</Badge>{selected.openings_count ? <Badge variant="outline">{selected.openings_count} vaga(s)</Badge> : null}<Badge variant="outline">{selected.candidates_count != null ? `${selected.candidates_count} candidatura(s) informada(s)` : 'Candidaturas: não divulgado'}</Badge></div><Separator /><div><h3 className="mb-2 font-semibold text-foreground">Resumo da vaga</h3><div className="whitespace-pre-wrap leading-6 text-muted-foreground">{selected.description}</div></div>{selected.requirements && <div><h3 className="mb-2 font-semibold text-foreground">Requisitos</h3><div className="whitespace-pre-wrap leading-6 text-muted-foreground">{selected.requirements}</div></div>}{selected.application_method && <div><h3 className="mb-2 font-semibold text-foreground">Como se candidatar</h3><p className="mb-2 text-muted-foreground">Método: <strong className="text-foreground">{selected.application_method}</strong></p><div className="whitespace-pre-wrap leading-6 text-muted-foreground">{selected.application_instructions || 'Siga as instruções da empresa anunciadas na vaga.'}</div>{selected.application_email && <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3"><p className="font-medium text-foreground">E-mail para candidatura</p><p className="mt-1 break-all text-primary">{selected.application_email}</p></div>}</div>}</div><DialogFooter className="flex-col flex-wrap gap-2 sm:flex-row">{selected.application_email && <Button variant="outline" onClick={() => openEmailApplication(selected)} className="gap-1.5"><Mail className="h-4 w-4" /> Enviar currículo por e-mail</Button>}{isValidApplicationUrl(selected.application_link) && <Button onClick={() => openApplication(selected)} className="gap-1.5"><ExternalLink className="h-4 w-4" /> Candidatar-se no site</Button>}</DialogFooter></>}</DialogContent></Dialog>
    </>
  );
  // Logado: mesmo layout do app (menu lateral/topbar). Público: cabeçalho próprio.
  if (user) return <StudentAppShell>{content}</StudentAppShell>;
  return (
    <div className="relative min-h-dvh bg-background selection:bg-primary/20">
      <Watermark />
      <AppHeader />
      {content}
    </div>
  );
}