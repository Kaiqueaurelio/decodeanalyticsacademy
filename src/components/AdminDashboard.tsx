import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase as supabaseTyped } from '@/integrations/supabase/client';
const supabase = supabaseTyped as any;
import { useAuth } from '@/hooks/useAuth';
import owlLogo from '@/assets/owl-icon.png';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  BookOpen, PenLine, Users, Megaphone, RefreshCw, Search, ChevronRight,
  Link as LinkIcon, FileText, FileUp, Plus, Activity,
  Eye, EyeOff, Edit, Trash2, Trophy, Medal, Award, Filter, X, Check,
  CheckCircle2, XCircle, CalendarDays, ArrowDownUp, FolderOpen, ChevronDown, LayoutDashboard,
  GraduationCap, AlertTriangle, Clock3, ShieldCheck, ExternalLink, History, Loader2, Sparkles, FileDown
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { motion, AnimatePresence } from 'framer-motion';
import { getSubjectColor } from '@/lib/subject-colors';
import { BY_SEMESTER, canonicalSubjectKey, subjectKey } from '@/lib/subject-semester-map';
import { ensureApostilaExists } from '@/lib/create-placeholder-apostila';
import { logMaintenance } from '@/lib/maintenance-logger';
import { AdminNotionGalleryCard } from './admin/AdminNotionGalleryCard';
import { NewApostilaPageButton } from './NewApostilaPageButton';
import { QuickCreateApostilaDialog } from './admin/QuickCreateApostilaDialog';


import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import { cn } from "@/lib/utils";
import { downloadStudentPerformancePdf } from '@/lib/student-performance-report';
import { fetchPlatformCounts, formatCount } from '@/lib/platform-counts';
import { computeAdminHealth } from '@/lib/admin-health';
import { auditApostilaPendencias, countByApostila } from '@/lib/apostila-pendencias';
import { Skeleton } from '@/components/ui/skeleton';


interface Props { 
  onNavigate: (tab: string) => void; 
  isAdmin?: boolean;
  filterSemester?: string;
  setFilterSemester?: (s: string) => void;
}

type ApostilaRow = {
  id: string; title: string; category: string | null;
  published: boolean; created_at: string; updated_at: string;
  status?: 'liberada' | 'bloqueada' | 'em_manutencao';
  content?: string | null;
};

type Ranking = {
  user_id: string; full_name: string; ra: string | null;
  avatar_url: string | null; total: number; hits: number;
  errors: number; accuracy: number;
};

type SortKey = 'created_desc' | 'created_asc' | 'updated_desc' | 'updated_asc';

type AnswerAccessLog = {
  id: string;
  user_id: string;
  exercise_id: string;
  apostila_id: string | null;
  access_type: string;
  allowed: boolean;
  returned_fields: string[];
  denial_reason: string | null;
  created_at: string;
};

const PAGE_SIZE = 12;

export function AdminDashboard({ onNavigate, isAdmin: isAdminProp, filterSemester, setFilterSemester }: Props) {
  const { user, isAdmin: authIsAdmin } = useAuth();
  const isAdmin = isAdminProp ?? authIsAdmin;
  const navigate = useNavigate();

  const [visibleWidgets, setVisibleWidgets] = useState<string[]>(() => {
    const saved = localStorage.getItem('decode:admin-widgets');
    return saved ? JSON.parse(saved) : ['apostilas', 'exercises', 'users', 'ads'];
  });
  const [showWidgetConfig, setShowWidgetConfig] = useState(false);

  useEffect(() => {
    localStorage.setItem('decode:admin-widgets', JSON.stringify(visibleWidgets));
  }, [visibleWidgets]);

  const toggleWidget = (id: string) => {
    setVisibleWidgets(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // null = ainda não carregou ou a consulta falhou (mostra "—", nunca zero falso).
  const [stats, setStats] = useState<{
    apostilas: number | null; exercises: number | null; users: number | null;
    comments: number | null; likes: number | null; ads: number | null;
  }>({ apostilas: null, exercises: null, users: null, comments: null, likes: null, ads: null });
  const [fixedApostilas, setFixedApostilas] = useState<Record<string, string>>({});
  const [apostilas, setApostilas] = useState<ApostilaRow[]>([]);
  const [validationSummary, setValidationSummary] = useState<{ open_alerts: number; open_errors: number; apostilas_with_open_alerts: number } | null>(null);
  // Fonte única com a tela Revisão (get_review_queue) e com a auditoria de
  // pendências: null = ainda não consultado/falhou (nunca vira zero falso).
  const [reviewPendingIds, setReviewPendingIds] = useState<string[] | null>(null);
  const [incompleteIds, setIncompleteIds] = useState<string[] | null>(null);
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [engagement, setEngagement] = useState<{ day: string; apostilas: number; exercises: number }[]>([]);
  const [answerAccessLog, setAnswerAccessLog] = useState<AnswerAccessLog[]>([]);


  // Filtros
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateUntil, setDateUntil] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('updated_desc');

  // Paginação
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const adminLoaderRef = useRef<HTMLDivElement>(null);
  // Pasta aberta no grid por categoria
  const [openCategory, setOpenCategory] = useState<string | null>(null);



  // Seleção em lote
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Confirmações
  const [deleteTarget, setDeleteTarget] = useState<ApostilaRow | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkSemesterOpen, setBulkSemesterOpen] = useState(false);
  const [targetSemester, setTargetSemester] = useState<string>('1');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickCreateCategory, setQuickCreateCategory] = useState<string | null>(null);
  const [quickCreateSemester, setQuickCreateSemester] = useState<number | null>(null);



  // Detalhe do aluno
  const [studentDetail, setStudentDetail] = useState<any | null>(null);
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentPdfLoading, setStudentPdfLoading] = useState(false);
  const [historyApostilaFilter, setHistoryApostilaFilter] = useState<string>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'correct' | 'wrong'>('all');
  const [historyPage, setHistoryPage] = useState(1);
  const HISTORY_PAGE_SIZE = 10;

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    // Timeout: sem isso, uma consulta travada deixa o painel em spinner infinito.
    const timeout = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('admin-load-timeout')), 20000),
    );
    try {
      await Promise.race([loadData(), timeout]);
    } catch (err) {
      console.error(err);
      const timedOut = err instanceof Error && err.message === 'admin-load-timeout';
      setLoadError(timedOut
        ? 'O painel demorou demais para carregar (mais de 20 segundos). Verifique sua conexão e tente novamente.'
        : 'Não foi possível carregar o painel. Tente novamente.');
      toast.error('Não foi possível atualizar o painel. Os dados anteriores foram preservados.');
    } finally {
      setLoading(false);
    }
  };

  const loadData = async () => {
    try {
      const since = new Date(Date.now() - 6 * 86400000);
      since.setHours(0, 0, 0, 0);
      const [counts, c, l, list, rank, views, answers, fixedData, validation, reviewQueue, exerciseLinks, materialLinks, pageTexts] = await Promise.all([
        fetchPlatformCounts(supabase),
        supabase.from('apostila_comments').select('id', { count: 'exact', head: true }),
        supabase.from('apostila_likes').select('id', { count: 'exact', head: true }),
        supabase.from('apostilas')
          .select('id,title,category,published,created_at,updated_at,semester,course,cover_url,teacher,content,status')
          .order('semester', { ascending: true }) // Ordenado por semestre primeiro
          .order('title', { ascending: true })

          .limit(1000), // Garantir que carregamos o suficiente para os Placeholders e Grid

        supabase.rpc('get_student_rankings', { _limit: 10 }),
        supabase.from('apostila_views').select('viewed_at').gte('viewed_at', since.toISOString()).limit(5000),
        supabase.from('answers').select('created_at').gte('created_at', since.toISOString()).limit(5000),
        supabase.from('fixed_apostilas').select('semester, subject_key, apostila_id'),
        (supabase.rpc as any)('get_apostila_validation_dashboard', { _limit: 1 }),
        (supabase.rpc as any)('get_review_queue'),
        supabase.from('exercises').select('apostila_id').limit(5000),
        supabase.from('apostila_materials').select('apostila_id').limit(5000),
        supabase.from('apostila_pages').select('apostila_id, title, content').limit(5000),
      ]);

      const failed = [c, l, list, rank, views, answers, fixedData]
        .filter((result) => result.error);
      if (failed.length > 0) {
        console.error('[AdminDashboard] falha parcial ao sincronizar:', failed.map((result) => result.error));
        toast.error('Parte do painel não pôde ser atualizada. Os dados já carregados foram mantidos.');
      }
      
      const fixedMap: Record<string, string> = {};
      if (!fixedData.error) {
        (fixedData.data || []).forEach((f: any) => {
          fixedMap[`${f.semester}-${f.subject_key}`] = f.apostila_id;
        });
        setFixedApostilas(fixedMap);
      }
      setStats((previous) => ({
        apostilas: counts.apostilasTotal ?? previous.apostilas,
        exercises: counts.exercicios ?? previous.exercises,
        users: counts.usuarios ?? previous.users,
        comments: c.error ? previous.comments : (c.count ?? null),
        likes: l.error ? previous.likes : (l.count ?? null),
        ads: counts.anuncios ?? previous.ads,
      }));
      if (!list.error) setApostilas(list.data || []);
      if (!validation.error && validation.data?.summary) setValidationSummary(validation.data.summary);
      // Mesma fila da tela Revisão: pendente lá = pendente aqui.
      if (!reviewQueue.error && Array.isArray(reviewQueue.data)) {
        setReviewPendingIds(reviewQueue.data.map((item: any) => item.id).filter(Boolean));
      }
      // Mesma auditoria da tela Verificar Apostilas (glossário/exercícios/materiais).
      if (!list.error && !exerciseLinks.error && !materialLinks.error && !pageTexts.error) {
        const pageText: Record<string, string> = {};
        for (const pg of pageTexts.data || []) {
          pageText[pg.apostila_id] = `${pageText[pg.apostila_id] || ''} ${pg.title || ''} ${pg.content || ''}`;
        }
        const withPages = (list.data || []).map((a: any) => ({ ...a, content: `${a.content || ''} ${pageText[a.id] || ''}` }));
        const audited = auditApostilaPendencias(
          withPages,
          countByApostila(exerciseLinks.data || []),
          countByApostila(materialLinks.data || []),
        );
        setIncompleteIds(audited.filter((row) => row.missing.length > 0).map((row) => row.id));
      }
      if (!rank.error) setRankings(rank.data || []);

      // Engajamento real dos últimos 7 dias
      const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      const buckets: { key: string; day: string; apostilas: number; exercises: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        buckets.push({ key: d.toDateString(), day: DAYS[d.getDay()], apostilas: 0, exercises: 0 });
      }
      const idx = new Map(buckets.map((b, i) => [b.key, i]));
      (views.data || []).forEach((r: any) => {
        const i = idx.get(new Date(r.viewed_at).toDateString());
        if (i !== undefined) buckets[i].apostilas++;
      });
      (answers.data || []).forEach((r: any) => {
        const i = idx.get(new Date(r.created_at).toDateString());
        if (i !== undefined) buckets[i].exercises++;
      });
      if (!views.error && !answers.error) {
        setEngagement(buckets.map(({ day, apostilas, exercises }) => ({ day, apostilas, exercises })));
      }

      const { data: accessData, error: accessError } = await supabase
        .from('exercise_answer_access_log')
        .select('id,user_id,exercise_id,apostila_id,access_type,allowed,returned_fields,denial_reason,created_at')
        .order('created_at', { ascending: false })
        .limit(20);
      if (!accessError) setAnswerAccessLog((accessData || []) as AnswerAccessLog[]);

    } catch (err) {
      // Propaga para load(), que mostra erro com opção de tentar novamente.
      throw err;
    }
  };

  useEffect(() => {
    if (isAdmin) load();
    else setLoading(false);
  }, [isAdmin]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    apostilas.forEach((a) => a.category && set.add(a.category));
    return Array.from(set).sort();
  }, [apostilas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
    const untilTs = dateUntil ? new Date(dateUntil + 'T23:59:59').getTime() : null;

    let list = apostilas.filter((a) => {
      if (q && !a.title.toLowerCase().includes(q) && !(a.category || '').toLowerCase().includes(q)) return false;
      if (statusFilter === 'published' && !a.published) return false;
      if (statusFilter === 'draft' && a.published) return false;
      
      const isEnem = (a.category || '').toUpperCase().includes('ENEM');
      
      // Detecção de aba para separação ENEM vs Faculdade
      const searchParams = new URLSearchParams(window.location.search);
      const activeTab = searchParams.get('tab');
      
      if (activeTab === 'cc-apostilas' && isEnem) return false;
      if (activeTab === 'enem-apostilas' && !isEnem) return false;

      if (categoryFilter === '__uncategorized' && a.category?.trim()) return false;
      if (categoryFilter !== 'all' && categoryFilter !== '__uncategorized' && a.category !== categoryFilter) return false;
      
      // Filtro de semestre integrado
      if (filterSemester && filterSemester !== 'all') {
        const rowSemester = (a as any).semester;
        if (rowSemester !== undefined && rowSemester !== null) {
           if (rowSemester.toString() !== filterSemester) return false;
        } else if (filterSemester !== '0' && filterSemester !== 'none') {
           return false;
        }
      }

      const ts = new Date(a.created_at).getTime();
      if (fromTs && ts < fromTs) return false;
      if (untilTs && ts > untilTs) return false;
      return true;
    });

    // A área administrativa precisa exibir cada registro real. Apostilas com o
    // mesmo título podem representar páginas/aulas diferentes do mesmo caderno;
    // agrupá-las pelo título fazia páginas recém-criadas desaparecerem da lista.

    const searchParams = new URLSearchParams(window.location.search);
    const activeTab = searchParams.get('tab');
    const isCcTab = activeTab === 'cc-apostilas';

    // Placeholders para o Admin Dashboard
    if (isCcTab) {
      const activeSemNum = filterSemester && filterSemester !== 'all' && filterSemester !== 'none' ? parseInt(filterSemester, 10) : null;
      
      // Se tiver semestre selecionado, mostra placeholders apenas desse semestre
      // Se não tiver, mostra de TODOS os semestres para garantir visibilidade da grade
      const semestersToDisplay = activeSemNum !== null ? [activeSemNum] : [1, 2, 3, 4, 5, 6, 7, 8];
      
      const existingCategoriesKeys = new Set(apostilas.map(a => subjectKey(a.category || '')));
      let allPlaceholders: any[] = [];

      semestersToDisplay.forEach(semNum => {
        const canonicalSubjects = BY_SEMESTER[semNum] || [];
        const placeholders = canonicalSubjects
          .filter((subject: string) => !existingCategoriesKeys.has(subjectKey(subject)))
          .filter((subject: string) => !q || subject.toLowerCase().includes(q))
          .map((subject: string, idx: number) => ({
            id: `placeholder-admin-dash-${semNum}-${idx}`,
            title: `[GRADE] ${subject}`,
            category: subject,
            semester: semNum,
            published: true,
            created_at: new Date(2000, 0, 1).toISOString(), // Antigo para ficar no fim se ordenado por desc
            updated_at: new Date(2000, 0, 1).toISOString(),
            isPlaceholder: true
          }));
        allPlaceholders = [...allPlaceholders, ...placeholders];
      });
        
      list = [...list, ...allPlaceholders] as any[];
    }

    const sorted = [...list].sort((x, y) => {
      switch (sortKey) {
        case 'created_asc': return new Date(x.created_at).getTime() - new Date(y.created_at).getTime();
        case 'updated_desc': return new Date(y.updated_at).getTime() - new Date(x.updated_at).getTime();
        case 'updated_asc': return new Date(x.updated_at).getTime() - new Date(y.updated_at).getTime();
        default: return new Date(y.created_at).getTime() - new Date(x.created_at).getTime();
      }
    });
    return sorted;
  }, [apostilas, search, statusFilter, categoryFilter, filterSemester, dateFrom, dateUntil, sortKey]);

  // Reset paginação quando filtros mudam
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [search, statusFilter, categoryFilter, filterSemester, dateFrom, dateUntil, sortKey]);

  const visibleItems = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = visibleCount < filtered.length;

  // A listagem principal representa disciplinas, e não uma sequência confusa de
  // apostilas. A apostila só é exibida depois que o administrador abre a pasta.
  const folders = useMemo(() => {
    const grouped = new Map<string, ApostilaRow[]>();
    for (const apostila of filtered) {
      const name = apostila.category?.trim() || 'Sem disciplina';
      const items = grouped.get(name) || [];
      items.push(apostila);
      grouped.set(name, items);
    }
    return [...grouped.entries()]
      .map(([name, items]) => ({
        name,
        items: items.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
        semester: (items[0] as any)?.semester as number | null | undefined,
      }))
      .sort((a, b) => (a.semester || 99) - (b.semester || 99) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [filtered]);

  const openedFolder = folders.find((folder) => folder.name === openCategory) || null;

  // Rolagem infinita no acervo administrativo
  useEffect(() => {
    if (!hasMore) return;
    const el = adminLoaderRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let done = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (done) return;
        if (entries[0]?.isIntersecting) {
          done = true;
          // Use requestIdleCallback or setTimeout to avoid layout thrashing during scroll
          if ('requestIdleCallback' in window) {
            (window as any).requestIdleCallback(() => setVisibleCount((c) => c + PAGE_SIZE));
          } else {
            setTimeout(() => setVisibleCount((c) => c + PAGE_SIZE), 1);
          }
        }
      },
      { root: null, rootMargin: '800px 0px', threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);



  // Sincroniza seleção quando a lista filtrada muda (remove ids fora)
  useEffect(() => {
    setSelected((prev) => {
      const valid = new Set(filtered.map((a) => a.id));
      const next = new Set<string>();
      prev.forEach((id) => { if (valid.has(id)) next.add(id); });
      return next;
    });
  }, [filtered]);

  const allVisibleSelected = visibleItems.length > 0 && visibleItems.every((i) => selected.has(i.id));
  const toggleSelectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleItems.forEach((i) => next.delete(i.id));
      else visibleItems.forEach((i) => next.add(i.id));
      return next;
    });
  };
  const toggleSelectOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const clearSelection = () => setSelected(new Set());

  const handleQuickCreate = (kind: 'link' | 'pdf' | 'text') => {
    sessionStorage.setItem('admin.quickCreate', kind);
    onNavigate('apostilas');
  };

  const handleTogglePublish = async (a: ApostilaRow) => {
    setBusyId(a.id);
    const nextPublished = !a.published;
    const nextStatus = nextPublished ? 'liberada' : 'bloqueada'; // Manter a opção de bloquear manualmente se desejar, mas padrão será liberada
    
    const { error } = await supabase
      .from('apostilas')
      .update({ published: nextPublished, status: nextStatus })
      .eq('id', a.id);
      
    setBusyId(null);
    if (error) { toast.error('Erro: ' + error.message); return; }
    
    setApostilas((prev) => prev.map((x) => x.id === a.id ? { ...x, published: nextPublished, status: nextStatus } : x));
    
    logMaintenance(
      a.id, 
      nextPublished ? 'publish' : 'unpublish', 
      `Status alterado para ${nextStatus}`
    );
    
    toast.success(nextPublished ? 'Publicada' : 'Despublicada');
  };
  
  const handleStatusChange = async (a: ApostilaRow, status: 'liberada' | 'bloqueada' | 'em_manutencao') => {
    setBusyId(a.id);
    const isPublished = status === 'liberada';
    
    const { error } = await supabase
      .from('apostilas')
      .update({ status, published: isPublished })
      .eq('id', a.id);
      
    setBusyId(null);
    if (error) { toast.error('Erro: ' + error.message); return; }
    
    setApostilas((prev) => prev.map((x) => x.id === a.id ? { ...x, status, published: isPublished } : x));
    
    logMaintenance(
      a.id, 
      'update_status', 
      `Status alterado para ${status}`
    );
    
    toast.success(`Status da apostila alterado para ${status.replace('_', ' ')}`);
  };

  const handleEdit = async (a: ApostilaRow) => {
    if ((a as any).isPlaceholder || a.id.startsWith('placeholder')) {
      try {
        setBusyId(a.id);
        const realId = await ensureApostilaExists(a as any);
        setBusyId(null);
        toast.success(`Apostila "${a.title.replace(/^\[GRADE\]\s*/i, '')}" iniciada!`);
        navigate(`/admin/apostilas/${realId}`);
      } catch (err: any) {
        setBusyId(null);
        toast.error('Erro ao iniciar apostila: ' + (err?.message || 'Tente novamente.'));
      }
    } else {
      navigate(`/admin/apostilas/${a.id}`);
    }
  };


  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const { error } = await supabase.from('apostilas').delete().eq('id', deleteTarget.id);
    setBusyId(null);
    if (error) { toast.error('Erro: ' + error.message); return; }
    setApostilas((prev) => prev.filter((x) => x.id !== deleteTarget.id));
    toast.success('Apostila excluída');
    setDeleteTarget(null);
  };

  // Ações em lote
  const bulkSetPublished = async (publish: boolean) => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setBulkBusy(true);
    const { error } = await supabase.from('apostilas').update({ published: publish }).in('id', ids);
    setBulkBusy(false);
    if (error) { toast.error('Erro: ' + error.message); return; }
    setApostilas((prev) => prev.map((x) => selected.has(x.id) ? { ...x, published: publish } : x));
    toast.success(`${ids.length} apostila(s) ${publish ? 'publicadas' : 'despublicadas'}`);
    clearSelection();
  };

  const bulkDelete = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setBulkBusy(true);
    const { error } = await supabase.from('apostilas').delete().in('id', ids);
    setBulkBusy(false);
    if (error) { toast.error('Erro: ' + error.message); return; }
    setApostilas((prev) => prev.filter((x) => !selected.has(x.id)));
    toast.success(`${ids.length} apostila(s) excluídas`);
    clearSelection();
    setBulkDeleteOpen(false);
  };

  const bulkMoveSemester = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    const sem = parseInt(targetSemester, 10);
    if (isNaN(sem)) return;
    setBulkBusy(true);
    const { error } = await supabase.from('apostilas').update({ semester: sem }).in('id', ids);
    setBulkBusy(false);
    if (error) { toast.error('Erro: ' + error.message); return; }
    setApostilas((prev) => prev.map((x) => selected.has(x.id) ? { ...x, semester: sem } as any : x));
    toast.success(`${ids.length} apostila(s) movidas para o semestre ${sem}`);
    clearSelection();
    setBulkSemesterOpen(false);
  };

  const handleFixApostila = async (apostilaId: string, semester: number, category: string) => {
    const sKey = canonicalSubjectKey(category);
    if (!sKey) return;
    
    setBulkBusy(true);
    try {
      const { error } = await supabase
        .from('fixed_apostilas')
        .upsert(
          { 
            semester, 
            subject_key: sKey, 
            apostila_id: apostilaId 
          }, 
          { onConflict: 'semester,subject_key' }
        );
      
      if (error) throw error;
      
      setFixedApostilas(prev => ({
        ...prev,
        [`${semester}-${sKey}`]: apostilaId
      }));
      toast.success('Apostila fixada para esta matéria!');
    } catch (err: any) {
      console.error(err);
      toast.error('Erro ao fixar apostila: ' + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleUnfixApostila = async (semester: number, category: string) => {
    const sKey = canonicalSubjectKey(category);
    if (!sKey) return;
    
    setBulkBusy(true);
    try {
      const { error } = await supabase
        .from('fixed_apostilas')
        .delete()
        .match({ semester, subject_key: sKey });
      
      if (error) throw error;
      
      setFixedApostilas(prev => {
        const next = { ...prev };
        delete next[`${semester}-${sKey}`];
        return next;
      });
      toast.success('Fixação removida');
    } catch (err: any) {
      console.error(err);
      toast.error('Erro ao remover fixação');
    }
  };


  // Detalhe do aluno
  const openStudent = async (r: Ranking) => {
    setStudentLoading(true);
    setStudentDetail({ loading: true, ranking: r });
    setHistoryApostilaFilter('all');
    setHistoryStatusFilter('all');
    setHistoryPage(1);
    const { data, error } = await supabase.rpc('get_student_detail', { _user_id: r.user_id });
    setStudentLoading(false);
    if (error) { toast.error('Erro: ' + error.message); setStudentDetail(null); return; }
    setStudentDetail({ ...data, ranking: r });
  };

  const exportStudentPerformancePdf = async () => {
    const userId = studentDetail?.ranking?.user_id;
    if (!userId) return;
    setStudentPdfLoading(true);
    const { data, error } = await supabase.rpc('get_student_performance_report', { _user_id: userId });
    setStudentPdfLoading(false);
    if (error) {
      const ranking = studentDetail?.ranking;
      if (studentDetail && !studentDetail.loading) {
        downloadStudentPerformancePdf({
          ...studentDetail,
          profile: studentDetail.profile || {
            full_name: ranking?.full_name,
            ra: ranking?.ra,
            email: ranking?.email,
            course: ranking?.course,
            semester: ranking?.semester,
          },
        } as any, ranking);
        toast.info('Relatório gerado com os dados já carregados no painel. Aplique a migração de segurança para habilitar o conjunto completo no backend.');
        return;
      }
      toast.error('Não foi possível gerar o relatório: ' + error.message);
      return;
    }
    downloadStudentPerformancePdf(data || {}, {
      full_name: studentDetail?.ranking?.full_name,
      ra: studentDetail?.ranking?.ra,
    });
    toast.success('Relatório PDF gerado.');
  };

  const clearFilters = () => {
    setSearch(''); setStatusFilter('all'); setCategoryFilter('all');
    setDateFrom(''); setDateUntil(''); setSortKey('created_desc');
  };

  const handleExportAcervo = () => {
    if (filtered.length === 0) {
      toast.error('Nenhum dado para exportar.');
      return;
    }

    const headers = ['ID', 'Título', 'Categoria', 'Semestre', 'Status', 'Criado em', 'Atualizado em', 'Professor'];
    const rows = filtered.map(a => [
      a.id,
      a.title,
      a.category || '',
      (a as any).semester || '',
      a.published ? 'Ativo' : 'Rascunho',
      new Date(a.created_at).toLocaleDateString(),
      new Date(a.updated_at).toLocaleDateString(),
      (a as any).teacher || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `acervo-decode-academy-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success('Acervo exportado com sucesso (CSV).');
  };
  const hasFilters = !!search || statusFilter !== 'all' || categoryFilter !== 'all'
    || !!dateFrom || !!dateUntil || sortKey !== 'created_desc';

  const cards = [
    { label: 'Apostilas (total)', value: stats.apostilas, icon: BookOpen, tone: 'primary' as const, tab: 'apostilas' },
    { label: 'Exercícios', value: stats.exercises, icon: PenLine, tone: 'accent' as const, tab: 'exercises' },
    { label: 'Usuários', value: stats.users, icon: Users, tone: 'primary' as const, tab: 'users' },
    { label: 'Anúncios', value: stats.ads, icon: Megaphone, tone: 'accent' as const, tab: 'ads' },
  ];


  const totalEngagement = engagement.reduce((s, d) => s + d.apostilas + d.exercises, 0);
  const contentHealth = useMemo(() => {
    const now = Date.now();
    const drafts = apostilas.filter((item) => !item.published);
    const staleDrafts = drafts.filter((item) => {
      const updatedAt = new Date(item.updated_at || item.created_at).getTime();
      return Number.isFinite(updatedAt) && now - updatedAt > 30 * 86400000;
    });
    const withoutCategory = apostilas.filter((item) => !item.category?.trim());
    const publishedEmpty = apostilas.filter((item) => {
      if (!item.published) return false;
      const text = String((item as any).content || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/comece a escrever aqui\.?/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return text.length < 20;
    });
    const health = computeAdminHealth({
      apostilaIds: apostilas.map((item) => item.id),
      structuralIssueIds: [...withoutCategory, ...publishedEmpty].map((item) => item.id),
      diagnosticAffected: validationSummary ? validationSummary.apostilas_with_open_alerts : null,
      reviewPendingIds,
      incompleteIds,
    });
    return { drafts, staleDrafts, withoutCategory, publishedEmpty, ...health };
  }, [apostilas, validationSummary, reviewPendingIds, incompleteIds]);

  const mostRecentlyEdited = useMemo(() => {
    return [...apostilas].sort((left, right) => {
      const rightDate = new Date(right.updated_at || right.created_at).getTime();
      const leftDate = new Date(left.updated_at || left.created_at).getTime();
      return rightDate - leftDate;
    })[0] ?? null;
  }, [apostilas]);


  if (loading && apostilas.length === 0 && stats.apostilas === null) {
    return (
      <div className="space-y-4 px-2" role="status" aria-label="Carregando painel administrativo">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        <p className="text-xs text-muted-foreground">Carregando a Central… nenhum contador é zero até as fontes responderem.</p>
      </div>
    );
  }

  if (loadError && apostilas.length === 0 && stats.apostilas === null) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center" role="alert">
        <AlertTriangle className="h-8 w-8 text-destructive" />
        <p className="max-w-md text-sm text-muted-foreground">{loadError}</p>
        <Button onClick={load}>Tentar novamente</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-20">
      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 px-2">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="h-8 w-1 bg-primary rounded-full" />
            <h1 className="text-3xl font-black tracking-tighter uppercase">
              Administração
            </h1>
          </div>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            Primeiro o que precisa de atenção, depois os números. Clique numa pendência para resolver.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="sm" 
            className="rounded-xl border-primary/10 bg-primary/5 hover:bg-primary/10 transition-all duration-300"
            onClick={load}
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} />
            Atualizar
          </Button>
          <Button 
            variant="ghost" 
            size="icon" 
            className="rounded-xl hover:bg-muted"
            onClick={() => setShowWidgetConfig(true)}
          >
            <LayoutDashboard className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* 1) Atenção primeiro: pendências clicáveis, antes de qualquer número. */}
      <section className="space-y-3 px-2" aria-label="Pendências que precisam de atenção">
        <h2 className="text-base font-bold">Precisa de atenção</h2>
        {(() => {
          const items = [
            (validationSummary?.open_alerts ?? 0) > 0 && {
              key: 'erros', tone: (validationSummary!.open_errors > 0 ? 'border-red-500/30 bg-red-500/5' : 'border-amber-500/30 bg-amber-500/5'),
              title: validationSummary!.open_errors > 0
                ? `${validationSummary!.open_errors} erro(s) crítico(s) no diagnóstico`
                : `${validationSummary!.open_alerts} alerta(s) aberto(s) no diagnóstico`,
              desc: `${validationSummary!.open_alerts} alerta(s) aberto(s) nas apostilas`,
              action: 'Verificar apostilas', tab: 'apostila-validation',
            },
            (contentHealth.reviewPending ?? 0) > 0 && {
              key: 'revisao', tone: 'border-amber-500/30 bg-amber-500/5',
              title: `${contentHealth.reviewPending} apostila(s) aguardando revisão`,
              desc: 'Mesma fila da tela Revisão de apostilas — ainda não liberadas aos alunos',
              action: 'Abrir Revisão', tab: '__route:/revisao',
            },
            (contentHealth.incomplete ?? 0) > 0 && {
              key: 'incompletas', tone: 'border-amber-500/30 bg-amber-500/5',
              title: `${contentHealth.incomplete} apostila(s) incompleta(s)`,
              desc: 'Falta glossário, exercícios (mín. 5) ou materiais — auditoria de pendências',
              action: 'Ver pendências', tab: 'apostila-validation',
            },
            !contentHealth.complete && {
              key: 'fonte-indisponivel', tone: 'border-border bg-card',
              title: 'Saúde ainda não confirmada',
              desc: 'Uma das fontes (diagnóstico, revisão ou pendências) não respondeu — o percentual não é 100% até ela responder',
              action: 'Sincronizar', tab: '__reload',
            },
            contentHealth.publishedEmpty.length > 0 && {
              key: 'vazias', tone: 'border-red-500/30 bg-red-500/5',
              title: `${contentHealth.publishedEmpty.length} apostila(s) publicada(s) sem conteúdo`,
              desc: 'O aluno abre e não encontra material',
              action: 'Corrigir agora', tab: 'apostila-validation',
            },
            contentHealth.withoutCategory.length > 0 && {
              key: 'categoria', tone: 'border-amber-500/30 bg-amber-500/5',
              title: `${contentHealth.withoutCategory.length} apostila(s) sem categoria`,
              desc: 'Ficam fora da organização por disciplina',
              action: 'Organizar', tab: 'apostilas',
            },
            contentHealth.staleDrafts.length > 0 && {
              key: 'rascunhos', tone: 'border-border bg-card',
              title: `${contentHealth.staleDrafts.length} rascunho(s) parado(s) há mais de 30 dias`,
              desc: 'Publicar, continuar ou descartar',
              action: 'Revisar rascunhos', tab: 'apostilas',
            },
          ].filter(Boolean) as Array<{ key: string; tone: string; title: string; desc: string; action: string; tab: string }>;
          if (items.length === 0) {
            return (
              <p className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Nenhuma pendência agora. Saúde das apostilas em {contentHealth.score}% (diagnóstico, revisão e pendências conferidos).
              </p>
            );
          }
          return (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (item.tab === '__reload') void load();
                    else if (item.tab.startsWith('__route:')) navigate(item.tab.slice('__route:'.length));
                    else onNavigate(item.tab);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${item.tone}`}
                >
                  <span>
                    <span className="block text-sm font-bold">{item.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{item.desc}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-primary">
                    {item.action} <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          );
        })()}
      </section>

      {/* Fluxos principais: linguagem clara, poucos ícones e acesso em um clique. */}
      <section className="space-y-3 px-2" aria-label="Ações rápidas da administração">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-bold">O que você precisa fazer?</h2>
            <p className="text-xs text-muted-foreground">Comece uma tarefa daqui, sem procurar a função em vários menus.</p>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">Acesso em um clique</span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <button
            type="button"
            className="min-h-24 rounded-xl border border-primary/40 bg-primary px-4 py-3 text-left text-primary-foreground shadow-lg shadow-primary/10 transition hover:-translate-y-0.5 hover:shadow-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => {
              setQuickCreateCategory(null);
              setQuickCreateSemester(null);
              setShowQuickCreate(true);
            }}
          >
            <span className="block text-sm font-black">Criar uma apostila</span>
            <span className="mt-1 block text-xs leading-relaxed opacity-85">Informe matéria, semestre e título no mesmo formulário.</span>
          </button>

          <button
            type="button"
            disabled={!mostRecentlyEdited}
            className="min-h-24 rounded-xl border border-border/80 bg-card/60 px-4 py-3 text-left transition hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => mostRecentlyEdited && handleEdit(mostRecentlyEdited)}
          >
            <span className="block text-sm font-bold">Continuar última edição</span>
            <span className="mt-1 block truncate text-xs text-muted-foreground" title={mostRecentlyEdited?.title}>
              {mostRecentlyEdited?.title || 'Nenhuma apostila disponível'}
            </span>
          </button>

          <button
            type="button"
            className="min-h-24 rounded-xl border border-border/80 bg-card/60 px-4 py-3 text-left transition hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => onNavigate('apostilas')}
          >
            <span className="block text-sm font-bold">Localizar e editar conteúdo</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Pesquise, filtre, publique, oculte ou organize as apostilas.</span>
          </button>

        </div>
        <details className="group">
          <summary className="cursor-pointer list-none py-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
            Mais ações (alunos, anúncios, exercícios, mídia, avisos, calendário)
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('users')}>
            <span className="block text-sm font-bold">Gerenciar alunos</span>
            <span className="mt-1 block text-xs text-muted-foreground">Cadastrar, localizar e ajustar acessos.</span>
          </button>

          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('ads')}>
            <span className="block text-sm font-bold">Gerenciar anúncios</span>
            <span className="mt-1 block text-xs text-muted-foreground">Criar, revisar e acompanhar campanhas.</span>
          </button>

          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('exercises')}>
            <span className="block text-sm font-bold">Gerenciar exercícios</span>
            <span className="mt-1 block text-xs text-muted-foreground">Revisar questões e atividades cadastradas.</span>
          </button>

          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('materials')}>
            <span className="block text-sm font-bold">Adicionar arquivo ou mídia</span>
            <span className="mt-1 block text-xs text-muted-foreground">Enviar PDF, vídeo, áudio ou documento.</span>
          </button>

          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('announcements')}>
            <span className="block text-sm font-bold">Publicar um aviso</span>
            <span className="mt-1 block text-xs text-muted-foreground">Comunique uma novidade aos alunos.</span>
          </button>

          <button type="button" className="min-h-20 rounded-xl border border-border/70 bg-card/30 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onNavigate('calendar')}>
            <span className="block text-sm font-bold">Agendar prova ou evento</span>
            <span className="mt-1 block text-xs text-muted-foreground">Cadastrar uma data no calendário acadêmico.</span>
          </button>
          </div>
        </details>
      </section>

      {/* Grid de Métricas Principais - Mais Limpo e Profissional */}
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-4 gap-4 px-2">
        {cards.map((card) => (
          <motion.div
            key={card.label}
            whileHover={{ y: -4 }}
            className="group cursor-pointer"
            onClick={() => onNavigate(card.tab)}
          >
            <Card className="relative overflow-hidden border-primary/10 bg-card/30 backdrop-blur-sm hover:border-primary/30 transition-all duration-500">
              <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                <card.icon className="h-12 w-12" />
              </div>
              <CardContent className="p-5">
                <div className="flex items-center gap-3 mb-3">
                  <div className={cn(
                    "p-2 rounded-lg",
                    card.tone === 'primary' ? "bg-primary/10 text-primary" : "bg-accent/10 text-accent"
                  )}>
                    <card.icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{card.label}</span>
                </div>
                <div className="flex items-end justify-between">
                  <div className="text-3xl font-bold tracking-tighter">
                    {formatCount(card.value)}
                  </div>
                  <div className="text-[10px] font-bold text-primary flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                    GERENCIAR <ChevronRight className="h-3 w-3" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Painel de Saúde e Integridade - NOVA SEÇÃO SOLICITADA */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-primary/10 bg-card/20 backdrop-blur-md overflow-hidden h-full">
            <CardHeader className="border-b border-white/5 pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-500" />
                  Saúde das Apostilas
                </CardTitle>
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                  {contentHealth.score === null ? 'SAÚDE —' : `${contentHealth.score}% OK`}
                </Badge>
              </div>
              <CardDescription>Auditoria automática de renderização</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[400px]">
                <div className="p-4 space-y-4">
                  {/* Status Geral */}
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Integridade Visual</span>
                      <span className="font-mono text-emerald-500">{contentHealth.score === null ? 'STATUS: AGUARDANDO FONTES' : contentHealth.score === 100 ? 'STATUS: NOMINAL' : 'STATUS: REQUER ATENÇÃO'}</span>
                    </div>
                    <Progress value={contentHealth.score ?? 0} className="h-2" aria-label={contentHealth.score === null ? 'Saúde ainda não confirmada' : `Saúde das apostilas em ${contentHealth.score}%`} />
                  </div>

                  {/* Lista de Alertas */}
                  <div className="space-y-1">
                    <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-2 px-1">Alertas Críticos</h4>
                    
                    {(validationSummary?.open_errors ?? 0) > 0 && (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 transition-colors group">
                        <div className="flex items-center gap-3">
                          <XCircle className="h-4 w-4 text-red-500" />
                          <div className="text-sm">
                            <p className="font-medium">{validationSummary!.open_errors} erro(s) crítico(s) no diagnóstico</p>
                            <p className="text-[10px] text-muted-foreground">{validationSummary!.open_alerts} alerta(s) aberto(s) — veja Verificar Apostilas</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {contentHealth.publishedEmpty.length > 0 && (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 transition-colors group">
                        <div className="flex items-center gap-3">
                          <XCircle className="h-4 w-4 text-red-500" />
                          <div className="text-sm">
                            <p className="font-medium">{contentHealth.publishedEmpty.length} Publicada(s) sem conteúdo</p>
                            <p className="text-[10px] text-muted-foreground">Aluno abre e não encontra material — veja Verificar Apostilas</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {contentHealth.withoutCategory.length > 0 && (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 hover:bg-amber-500/10 transition-colors group">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className="h-4 w-4 text-amber-500" />
                          <div className="text-sm">
                            <p className="font-medium">{contentHealth.withoutCategory.length} Sem Categoria</p>
                            <p className="text-[10px] text-muted-foreground">Afeta a organização por pastas</p>
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}

                    {contentHealth.staleDrafts.length > 0 && (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/10 hover:bg-primary/10 transition-colors group">
                        <div className="flex items-center gap-3">
                          <Clock3 className="h-4 w-4 text-primary" />
                          <div className="text-sm">
                            <p className="font-medium">{contentHealth.staleDrafts.length} Rascunhos Antigos</p>
                            <p className="text-[10px] text-muted-foreground">Inativos há mais de 30 dias</p>
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}

                    {apostilas.filter(a => !a.title || a.title.includes('Sem título')).length > 0 && (
                      <div className="flex items-center justify-between p-3 rounded-xl bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 transition-colors group">
                        <div className="flex items-center gap-3">
                          <XCircle className="h-4 w-4 text-red-500" />
                          <div className="text-sm">
                            <p className="font-medium">Títulos Ausentes</p>
                            <p className="text-[10px] text-muted-foreground">Identificadas apostilas sem nome</p>
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}

                    {(contentHealth.reviewPending ?? 0) > 0 && (
                      <button type="button" onClick={() => navigate('/revisao')} className="flex w-full items-center justify-between p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 hover:bg-amber-500/10 transition-colors text-left">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className="h-4 w-4 text-amber-500" />
                          <div className="text-sm">
                            <p className="font-medium">{contentHealth.reviewPending} aguardando revisão</p>
                            <p className="text-[10px] text-muted-foreground">Mesma fila da tela Revisão de apostilas</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                    {(contentHealth.incomplete ?? 0) > 0 && (
                      <button type="button" onClick={() => onNavigate('apostila-validation')} className="flex w-full items-center justify-between p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 hover:bg-amber-500/10 transition-colors text-left">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className="h-4 w-4 text-amber-500" />
                          <div className="text-sm">
                            <p className="font-medium">{contentHealth.incomplete} incompleta(s)</p>
                            <p className="text-[10px] text-muted-foreground">Glossário, exercícios ou materiais faltando</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                    {contentHealth.score === 100 && (
                      <div className="py-12 text-center space-y-3">
                        <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center">
                          <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                        </div>
                        <p className="text-sm text-muted-foreground">Tudo certo! Nenhuma inconsistência encontrada.</p>
                      </div>
                    )}
                  </div>
                </div>
              </ScrollArea>

              <div className="p-4 border-t border-white/5 bg-white/5">
                <Button variant="outline" className="w-full text-xs gap-2 rounded-xl" onClick={() => onNavigate('apostilas')}>
                  Gerenciar Acervo Acadêmico
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>


        {/* Acervo Administrativo e Ranking */}
        <div className="lg:col-span-2 space-y-8">
          {/* Aba de Comando Rápido */}
          <Card className="border-primary/10 bg-card/20 backdrop-blur-md overflow-hidden">
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-1.5">
                <CardTitle className="text-xl font-bold tracking-tight">
                  Gerenciar Apostilas
                </CardTitle>
                <CardDescription className="text-[10px] text-muted-foreground/60 flex items-center gap-2">
                  {(() => {
                    const real = filtered.filter((a) => !(a as any).isPlaceholder).length;
                    if (search.trim()) return `${real} apostila(s) · ${folders.length} matéria(s) encontrada(s)`;
                    return apostilas.length !== real
                      ? `${real} apostilas nesta grade · ${apostilas.length} no total`
                      : `${real} apostilas cadastradas`;
                  })()}
                </CardDescription>
              </div>
                <div className="flex items-center gap-2">
                  {/* Espaço para o buscador se for movido para o header no futuro */}
                </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Barra de Busca e Ações */}
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1 group">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input
                    placeholder="Filtrar por título, categoria ou professor..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10 bg-white/5 border-white/10 rounded-xl focus:ring-primary/30"
                  />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleExportAcervo} className="rounded-xl gap-2 border-primary/20">
                    <FileDown className="h-4 w-4" /> Exportar
                  </Button>
                  <Button onClick={() => setShowQuickCreate(true)} className="rounded-xl shadow-lg shadow-primary/20 gap-2">
                    <Plus className="h-4 w-4" /> Novo Conteúdo
                  </Button>
                  {selected.size > 0 && (
                    <div className="flex items-center gap-2 animate-in fade-in zoom-in duration-200">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl gap-2 border-primary/20 bg-primary/5 hover:bg-primary/10"
                        onClick={() => bulkSetPublished(true)}
                        disabled={bulkBusy}
                      >
                        <Eye className="h-4 w-4" /> Ativar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl gap-2 border-amber-500/20 bg-amber-500/5 hover:bg-amber-500/10"
                        onClick={() => bulkSetPublished(false)}
                        disabled={bulkBusy}
                      >
                        <EyeOff className="h-4 w-4" /> Ocultar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl gap-2"
                        onClick={() => setBulkSemesterOpen(true)}
                        disabled={bulkBusy}
                      >
                        <CalendarDays className="h-4 w-4" /> Mover
                      </Button>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => setBulkDeleteOpen(true)} 
                        className="rounded-xl gap-2"
                        disabled={bulkBusy}
                      >
                        <Trash2 className="h-4 w-4" /> Excluir ({selected.size})
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex flex-wrap items-center gap-2">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={toggleSelectAllVisible}
                  className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 text-[10px] uppercase tracking-wider"
                >
                  {allVisibleSelected ? 'Desmarcar Tudo' : 'Selecionar Visíveis'}
                </Button>

                {(new URLSearchParams(window.location.search).get('tab') === 'cc-apostilas' || new URLSearchParams(window.location.search).get('tab') === 'overview') && (
                  <Select 
                    value={filterSemester || 'all'} 
                    onValueChange={(v) => setFilterSemester?.(v)}
                  >
                    <SelectTrigger className="w-full max-w-[140px] h-9 bg-white/5 border-white/10 rounded-xl text-xs font-medium">
                      <GraduationCap className="h-3 w-3 mr-2 text-primary" />
                      <SelectValue placeholder="Semestre" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover/90 backdrop-blur-xl border-white/10 rounded-xl">
                      <SelectItem value="all">Grade Completa</SelectItem>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map(s => (
                        <SelectItem key={s} value={s.toString()}>{s}º Semestre</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-full max-w-[160px] h-9 bg-white/5 border-white/10 rounded-xl text-xs">
                    <SelectValue placeholder="Categoria" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/90 backdrop-blur-xl border-white/10 rounded-xl">
                    <SelectItem value="all">Todas Categorias</SelectItem>
                    {categories.map(c => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter as any}>
                  <SelectTrigger className="w-full max-w-[140px] h-9 bg-white/5 border-white/10 rounded-xl text-xs">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/90 backdrop-blur-xl border-white/10 rounded-xl">
                    <SelectItem value="all">Qualquer Status</SelectItem>
                    <SelectItem value="published">Publicadas</SelectItem>
                    <SelectItem value="draft">Rascunhos</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={sortKey} onValueChange={setSortKey as any}>
                  <SelectTrigger className="w-full max-w-[160px] h-9 bg-white/5 border-white/10 rounded-xl text-xs">
                    <SelectValue placeholder="Ordenação" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/90 backdrop-blur-xl border-white/10 rounded-xl">
                    <SelectItem value="created_desc">Mais Recentes</SelectItem>
                    <SelectItem value="created_asc">Mais Antigas</SelectItem>
                    <SelectItem value="updated_desc">Atualizadas Recente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Fluxo simples: disciplina (pasta) primeiro, apostila depois. */}
              {openedFolder ? (
                <section className="rounded-2xl border border-primary/30 bg-card/70 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"><FolderOpen className="h-5 w-5" /></div>
                      <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Caderno da matéria</p><h3 className="truncate text-base font-bold">{openedFolder.name}</h3></div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button 
                        onClick={() => {
                          setQuickCreateCategory(openedFolder.name);
                          setQuickCreateSemester(openedFolder.semester || null);
                          setShowQuickCreate(true);
                        }} 
                        className="rounded-xl shadow-lg shadow-primary/20 gap-2 bg-emerald-600 hover:bg-emerald-500 text-white"
                        size="sm"
                      >
                        <Plus className="h-4 w-4" /> Novo Caderno
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setOpenCategory(null)} className="rounded-xl">Voltar às matérias</Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {openedFolder.items.map((a) => {
                      const placeholder = (a as any).isPlaceholder || a.id.startsWith('placeholder');
                      return <div key={a.id} className="group relative flex flex-col min-h-44 rounded-xl border border-border/70 bg-muted/20 overflow-hidden transition hover:border-primary/50 hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary shadow-sm">
                        <button 
                          type="button" 
                          onClick={() => handleEdit(a)} 
                          className="flex-1 p-4 text-left focus-visible:outline-none"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                            <Badge variant={a.published ? 'default' : 'secondary'} className="text-[10px]">
                              {placeholder ? 'Criar' : a.published ? 'Publicada' : 'Oculta'}
                            </Badge>
                          </div>
                          <h4 className="mt-7 line-clamp-2 text-sm font-semibold group-hover:text-primary leading-tight">
                            {a.title.replace(/^\[GRADE\]\s*/i, '')}
                          </h4>
                          <p className="mt-2 text-[11px] text-muted-foreground">
                            {placeholder ? 'Clique para começar o material' : 'Clique para abrir e editar'}
                          </p>
                        </button>
                        
                        {!placeholder && (
                          <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-1 group-hover:translate-y-0">
                            <NewApostilaPageButton
                              apostilaId={a.id}
                              className="h-9 px-3 text-[10px] font-black uppercase tracking-wider gap-2 !border-emerald-500/20 !bg-emerald-500/10 !text-emerald-500 hover:!bg-emerald-500 hover:!text-white rounded-lg shadow-lg shadow-emerald-500/10"
                            />
                          </div>
                        )}
                      </div>;
                    })}
                  </div>
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  {folders.map((folder) => {
                    const realItems = folder.items.filter((item) => !(item as any).isPlaceholder);
                    const published = realItems.filter((item) => item.published).length;
                    return <div key={folder.name} className="group relative flex min-h-28 items-center gap-3 rounded-xl border border-border/70 bg-card/50 p-4 text-left transition hover:border-primary/50 hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary">
                      <button 
                        type="button" 
                        onClick={() => setOpenCategory(folder.name)} 
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"><FolderOpen className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold" title={folder.name}>{folder.name}</span>
                          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                            <span>{realItems.length === 0 ? 'Sem apostila ainda — clique para criar' : `${published} publicada${published === 1 ? '' : 's'}`}{folder.semester ? ` · ${folder.semester}º semestre` : ''}</span>
                            <Badge variant="secondary" className="h-5 shrink-0 whitespace-nowrap px-1.5 text-[8px] leading-none">
                              {realItems.length} {realItems.length === 1 ? 'apostila' : 'apostilas'}
                            </Badge>
                          </span>
                        </span>
                      </button>
                      
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Seletor de Fixação */}
                        {folder.semester && folder.items.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className={cn(
                                  "h-8 w-8 rounded-lg transition-all",
                                  fixedApostilas[`${folder.semester}-${canonicalSubjectKey(folder.name)}`] 
                                    ? "text-yellow-500 bg-yellow-500/10" 
                                    : "text-muted-foreground hover:bg-white/5"
                                )}
                                title="Fixar Apostila"
                              >
                                <ShieldCheck className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 bg-popover/90 backdrop-blur-xl border-white/10">
                              <DropdownMenuLabel className="text-[10px] uppercase font-bold text-muted-foreground">Fixar para {folder.name}</DropdownMenuLabel>
                              <DropdownMenuSeparator className="bg-white/5" />
                              <ScrollArea className="h-[200px]">
                                {folder.items.map(item => (
                                  <DropdownMenuItem 
                                    key={item.id} 
                                    className="text-xs cursor-pointer flex items-center justify-between"
                                    onClick={() => handleFixApostila(item.id, folder.semester!, folder.name)}
                                  >
                                    <span className="truncate mr-2">{item.title}</span>
                                    {fixedApostilas[`${folder.semester}-${canonicalSubjectKey(folder.name)}`] === item.id && (
                                      <Check className="h-3 w-3 text-yellow-500 shrink-0" />
                                    )}
                                  </DropdownMenuItem>
                                ))}
                              </ScrollArea>
                              {fixedApostilas[`${folder.semester}-${canonicalSubjectKey(folder.name)}`] && (
                                <>
                                  <DropdownMenuSeparator className="bg-white/5" />
                                  <DropdownMenuItem 
                                    className="text-xs text-destructive cursor-pointer"
                                    onClick={() => handleUnfixApostila(folder.semester!, folder.name)}
                                  >
                                    Remover Fixação
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 rounded-lg text-emerald-500 hover:bg-emerald-500/10 opacity-100 transition-opacity"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuickCreateCategory(folder.name);
                            setQuickCreateSemester(folder.semester || null);
                            setShowQuickCreate(true);
                          }}
                          title="Adicionar Caderno"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                        <ChevronRight 
                          className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary cursor-pointer" 
                          onClick={() => setOpenCategory(folder.name)}
                        />
                      </div>
                    </div>;
                  })}
                </div>
              )}

              {/* Mantido temporariamente no DOM para preservar ações em lote, mas não exibido. */}
              <div className="hidden">
                {visibleItems.map((a) => (
                  <AdminNotionGalleryCard
                    key={a.id}
                    item={a}
                    selected={selected.has(a.id)}
                    onSelect={toggleSelectOne}
                    onEdit={handleEdit}
                    onDelete={(item) => setDeleteTarget(item)}
                    onStatusChange={handleStatusChange}
                    busyId={busyId}
                  />
                ))}
              </div>
              
            </CardContent>
          </Card>
        </div>
      </div>
      
      {/* Diálogos e Modais Administrativos */}
      <Dialog open={showWidgetConfig} onOpenChange={setShowWidgetConfig}>
        <DialogContent className="bg-popover/90 backdrop-blur-2xl border-white/10 rounded-3xl">
          <DialogHeader>
            <DialogTitle>Personalizar esta tela</DialogTitle>
            <DialogDescription>Escolha quais painéis e métricas deseja manter visíveis.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {['apostilas', 'exercises', 'users', 'ads', 'rankings', 'engagement'].map((id) => (
              <div key={id} className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
                <span className="text-sm font-medium capitalize">{id.replace('apostilas', 'Contéudos').replace('exercises', 'Exercícios').replace('users', 'Alunos').replace('ads', 'Publicidade')}</span>
                <Switch 
                  checked={visibleWidgets.includes(id)} 
                  onCheckedChange={() => toggleWidget(id)} 
                />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Gráficos e ranking: secundário, recolhido para a Central abrir enxuta. */}
      <details className="px-2">
        <summary className="cursor-pointer list-none py-1 text-sm font-bold hover:text-primary">
          Engajamento semanal e ranking de alunos
        </summary>
      <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-8">


        <Card className="lg:col-span-2 border-primary/10 bg-card/20 backdrop-blur-md">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">Engajamento Semanal</CardTitle>
              <CardDescription>Atividade real de leitura e exercícios</CardDescription>
            </div>
            <Badge variant="outline">{totalEngagement} Interações</Badge>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={engagement}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.1} vertical={false} />
                <XAxis dataKey="day" strokeOpacity={0.5} fontSize={12} />
                <YAxis strokeOpacity={0.5} fontSize={12} />
                <Tooltip 
                  cursor={{fill: 'rgba(var(--primary-rgb), 0.05)'}}
                  contentStyle={{backgroundColor: 'hsl(var(--card))', borderRadius: '12px', border: '1px solid hsl(var(--border))'}}
                />
                <Bar dataKey="apostilas" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="exercises" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-primary/10 bg-card/20 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Trophy className="h-5 w-5 text-yellow-500" />
              Ranking de Alunos
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[300px] px-4">
              <div className="space-y-2 pb-4">
                {rankings.map((r, idx) => (
                  <div key={r.user_id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-all cursor-pointer" onClick={() => openStudent(r)}>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-muted-foreground w-4">{idx + 1}º</span>
                      <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary border border-primary/20">
                        {r.avatar_url ? <img src={r.avatar_url} className="h-full w-full rounded-full object-cover" /> : r.full_name?.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="text-xs">
                        <p className="font-semibold line-clamp-1">{r.full_name}</p>
                        <p className="text-muted-foreground">{r.hits} acertos</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-500">{r.accuracy}%</Badge>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>



      </details>

      {/* Confirm individual delete */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-[2rem] border-primary/20 bg-card/95 backdrop-blur-xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-2xl font-black tracking-tighter">Excluir Apostila?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground font-medium">
              Esta ação não pode ser desfeita. O material "<strong>{deleteTarget?.title}</strong>" será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="rounded-xl font-bold">Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDelete}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 font-black"
            >
              {busyId === deleteTarget?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar Exclusão'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm bulk delete */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent className="bg-popover/90 backdrop-blur-2xl border-white/10 rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-2xl font-black tracking-tighter">Excluir em Lote</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground font-medium">
              Você está prestes a excluir permanentemente {selected.size} apostila(s). Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={bulkBusy} className="rounded-xl font-bold">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={bulkDelete}
              disabled={bulkBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl font-black"
            >
              {bulkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Excluir Tudo'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Card className="mt-6 border-amber-500/20 bg-amber-500/[0.03]">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-amber-600" /> Auditoria de acessos a gabaritos
          </CardTitle>
          <CardDescription>
            Registro dos últimos acessos a respostas corretas, explicações e respostas de referência.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {answerAccessLog.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum acesso registrado ainda ou a migração de auditoria ainda não foi aplicada.</p>
          ) : (
            <div className="space-y-2">
              {answerAccessLog.map((event) => (
                <div key={event.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/50 bg-background/60 p-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={event.allowed ? 'default' : 'destructive'}>{event.allowed ? 'Permitido' : 'Negado'}</Badge>
                      <span className="font-medium">{event.access_type}</span>
                      <span className="text-muted-foreground">{new Date(event.created_at).toLocaleString('pt-BR')}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      Aluno <code>{event.user_id.slice(0, 8)}…</code> · exercício <code>{event.exercise_id.slice(0, 8)}…</code>
                    </p>
                  </div>
                  <span className="max-w-[260px] text-right text-muted-foreground">
                    {event.allowed
                      ? `Campos: ${(event.returned_fields || []).join(', ') || 'nenhum'}`
                      : (event.denial_reason || 'Acesso bloqueado')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de detalhe do aluno */}
      <Dialog open={!!studentDetail} onOpenChange={(o) => !o && setStudentDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-semibold text-sm overflow-hidden">
                {studentDetail?.ranking?.avatar_url
                  ? <img src={studentDetail.ranking.avatar_url} alt="" className="w-full h-full object-cover" />
                  : (studentDetail?.ranking?.full_name || '?').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div>{studentDetail?.ranking?.full_name || 'Aluno'}</div>
                {studentDetail?.ranking?.ra && (
                  <DialogDescription className="text-xs">RA {studentDetail.ranking.ra}</DialogDescription>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-2"
                onClick={exportStudentPerformancePdf}
                disabled={studentPdfLoading || studentLoading || !!studentDetail?.loading}
              >
                {studentPdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                PDF
              </Button>
            </DialogTitle>
          </DialogHeader>

          {studentLoading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : studentDetail && !studentDetail.loading ? (
            <ScrollArea className="flex-1 -mx-6 px-6">
              <div className="space-y-5 pb-4">
                {/* Totais */}
                <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-center">
                    <p className="text-xs text-muted-foreground">Acertos</p>
                    <p className="text-2xl font-bold text-emerald-600">{studentDetail.hits ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-center">
                    <p className="text-xs text-muted-foreground">Erros</p>
                    <p className="text-2xl font-bold text-rose-600">{studentDetail.errors ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-primary/10 border border-primary/30 p-3 text-center">
                    <p className="text-xs text-muted-foreground">Precisão</p>
                    <p className="text-2xl font-bold text-primary">{studentDetail.accuracy ?? 0}%</p>
                  </div>
                </div>

                {/* Progresso por apostila */}
                <div>
                  <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <BookOpen className="h-4 w-4" /> Desempenho por apostila
                  </h3>
                  {(studentDetail.by_apostila || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 text-center">Sem dados ainda.</p>
                  ) : (
                    <div className="space-y-2">
                      {studentDetail.by_apostila.map((b: any) => (
                        <div key={b.apostila_id} className="rounded-lg border border-border/50 p-3">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <p className="text-sm font-medium truncate">{b.title || 'Apostila'}</p>
                            <Badge variant="outline" className="rounded-full text-xs shrink-0">
                              {b.accuracy}%
                            </Badge>
                          </div>
                          <Progress value={b.accuracy} className="h-1.5" />
                          <p className="text-xs text-muted-foreground mt-1.5">
                            <span className="text-emerald-600">{b.hits} acertos</span> ·{' '}
                            <span className="text-rose-600">{b.errors} erros</span> · total {b.total}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Histórico de tentativas */}
                {(() => {
                  const allHistory: any[] = studentDetail.history || [];
                  const apostilaOptions = Array.from(
                    new Map(
                      allHistory
                        .filter((h) => h.apostila_title)
                        .map((h) => [h.apostila_title, h.apostila_title])
                    ).values()
                  );
                  const filtered = allHistory.filter((h) => {
                    if (historyApostilaFilter !== 'all' && h.apostila_title !== historyApostilaFilter) return false;
                    if (historyStatusFilter === 'correct' && !h.is_correct) return false;
                    if (historyStatusFilter === 'wrong' && h.is_correct) return false;
                    return true;
                  });
                  const totalPages = Math.max(1, Math.ceil(filtered.length / HISTORY_PAGE_SIZE));
                  const page = Math.min(historyPage, totalPages);
                  const pageItems = filtered.slice((page - 1) * HISTORY_PAGE_SIZE, page * HISTORY_PAGE_SIZE);

                  return (
                    <div>
                      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                        <h3 className="text-sm font-semibold flex items-center gap-2">
                          <Filter className="h-4 w-4" /> Histórico de tentativas
                          <span className="text-xs font-normal text-muted-foreground">({filtered.length})</span>
                        </h3>
                        <div className="flex gap-2 flex-wrap">
                          <Select
                            value={historyApostilaFilter}
                            onValueChange={(v) => { setHistoryApostilaFilter(v); setHistoryPage(1); }}
                          >
                            <SelectTrigger className="h-8 text-xs w-full max-w-[180px]">
                              <SelectValue placeholder="Apostila" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Todas apostilas</SelectItem>
                              {apostilaOptions.map((t) => (
                                <SelectItem key={t} value={t}>{t}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select
                            value={historyStatusFilter}
                            onValueChange={(v: any) => { setHistoryStatusFilter(v); setHistoryPage(1); }}
                          >
                            <SelectTrigger className="h-8 text-xs w-full max-w-[140px]">
                              <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Todos</SelectItem>
                              <SelectItem value="correct">Acertos</SelectItem>
                              <SelectItem value="wrong">Erros</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {filtered.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma tentativa para os filtros.</p>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            {pageItems.map((h: any) => (
                              <div
                                key={h.id}
                                className={`flex items-start gap-2 rounded-lg p-2.5 border text-xs ${
                                  h.is_correct
                                    ? 'border-emerald-500/30 bg-emerald-500/5'
                                    : 'border-rose-500/30 bg-rose-500/5'
                                }`}
                              >
                                {h.is_correct
                                  ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                                  : <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />}
                                <div className="flex-1 min-w-0">
                                  <p className="text-foreground line-clamp-2">{h.question}</p>
                                  <p className="text-muted-foreground mt-0.5">
                                    {h.apostila_title || '—'} · {new Date(h.created_at).toLocaleString('pt-BR')}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>

                          {totalPages > 1 && (
                            <div className="flex items-center justify-between mt-3 text-xs">
                              <span className="text-muted-foreground">
                                Página {page} de {totalPages}
                              </span>
                              <div className="flex gap-1">
                                <Button
                                  size="sm" variant="outline" className="h-7 px-2"
                                  disabled={page <= 1}
                                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                                >Anterior</Button>
                                <Button
                                  size="sm" variant="outline" className="h-7 px-2"
                                  disabled={page >= totalPages}
                                  onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                                >Próxima</Button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </ScrollArea>
          ) : null}
        </DialogContent>
      </Dialog>


      <Dialog open={bulkSemesterOpen} onOpenChange={setBulkSemesterOpen}>
        <DialogContent className="bg-popover/90 backdrop-blur-2xl border-white/10 rounded-3xl">
          <DialogHeader>
            <DialogTitle>Mover em Lote</DialogTitle>
            <DialogDescription>
              Selecione o semestre de destino para as {selected.size} apostilas selecionadas.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Semestre de Destino</label>
              <Select value={targetSemester} onValueChange={setTargetSemester}>
                <SelectTrigger className="w-full bg-white/5 border-white/10 rounded-xl h-12">
                  <SelectValue placeholder="Escolha o semestre" />
                </SelectTrigger>
                <SelectContent className="bg-popover/90 backdrop-blur-xl border-white/10 rounded-xl">
                  {[0,1,2,3,4,5,6,7,8].map(s => (
                    <SelectItem key={s} value={s.toString()}>{s === 0 ? 'Bônus / ENEM' : `${s}º Semestre`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button 
              className="w-full h-12 rounded-xl shadow-lg shadow-primary/20 font-bold" 
              onClick={bulkMoveSemester}
              disabled={bulkBusy}
            >
              {bulkBusy ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
              Confirmar Movimentação
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <QuickCreateApostilaDialog 
        open={showQuickCreate} 
        onOpenChange={setShowQuickCreate} 
        onCreated={load}
        initialCategory={quickCreateCategory || undefined}
        initialSemester={quickCreateSemester?.toString()}
      />
    </div>
  );
}

export function DoubtHeatmapWidget() {
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.rpc('get_apostila_difficulty_heatmap')
      .then(({ data }: any) => {
        if (data) setHeatmap(data);
        setLoading(false);
      });
  }, []);

  if (loading) return <div className="h-48 animate-pulse bg-muted/20 rounded-2xl" />;

  return (
    <Card className="rounded-[2rem] border-white/5 bg-card/40 backdrop-blur-md overflow-hidden">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-orange-500/10">
            <Activity className="h-5 w-5 text-orange-500" />
          </div>
          <div>
            <CardTitle className="text-sm font-bold uppercase tracking-widest">Mapa de Calor de Dúvidas</CardTitle>
            <CardDescription className="text-[10px]">Apostilas com maior volume de anotações e interações</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {heatmap.map((item, idx) => (
            <div key={item.apostila_id} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold truncate max-w-[200px]">{item.title}</span>
                <span className="font-mono text-orange-500">{item.query_count} pts</span>
              </div>
              <Progress value={Math.min(100, (item.query_count / (heatmap[0]?.query_count || 1)) * 100)} className="h-1 bg-white/5" />
            </div>
          ))}
          {heatmap.length === 0 && (
            <p className="text-center py-6 text-xs text-muted-foreground italic">Nenhum dado de interação coletado ainda.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}


