import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ApostilaContentBoundary } from "@/components/ApostilaContentBoundary";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Check,
  Circle,
  CircleDot,
  Bookmark,
  BookmarkCheck,
  NotebookPen,
  Search as SearchIcon,
  Menu,
  X,
  Loader2,
  Clock,
  GraduationCap,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  ShieldAlert,
  Calendar,
  FileText,
  Download
} from "lucide-react";


import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUserProfile } from "@/hooks/queries/useUserProfile";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useQueryClient } from "@tanstack/react-query";
import logoOwl from "@/assets/owl-icon.png";
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useAuth } from "@/hooks/useAuth";
import { fixKnownAccents, getPageDisplayTitle, isPlaceholderPageContent, isSubstantialDuplicateContent, isTestPageTitle, normalizeContentForComparison } from '@/lib/content-formatting';
import { Badge } from "@/components/ui/badge";
import { extractChronologyDates, getApostilaPageSavedDate, isMissingApostilaPageSavedDateColumn, resolveApostilaDateFilter, sortApostilaPagesChronologically } from "@/lib/apostila-pages";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportApostilaToPDF } from "@/lib/apostila-pdf";
import { parseApostilaContent } from "@/lib/apostila-parser";
import { FlashcardsFromPart, QuickCheck, type QuickExercise } from "@/components/reader/PartExtras";
import { saveApostilaOffline, loadApostilaOffline } from "@/lib/offline-apostila";
import { searchReaderParts } from "@/lib/reader-search";
import "@/styles/reader.css";






interface Lesson {
  id: string;
  title: string;
  order_index: number;
  estimated_minutes: number | null;
  difficulty: string | null;
  content_status: string;
  progress_status: "in_progress" | "completed" | null;
  bookmarked: boolean;
  // Conteúdo local usado quando a página vem de apostila_pages, sem lição estruturada.
  content_md?: string;
  saved_date?: string | null;
}
interface Chapter {
  id: string;
  title: string;
  summary: string | null;
  order_index: number;
  estimated_minutes: number | null;
  lessons: Lesson[];
}
interface ModuleT {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  estimated_minutes: number | null;
  chapters: Chapter[];
}
interface Tree {
  apostila_id: string;
  modules: ModuleT[];
}

type FlatLesson = Lesson & { moduleTitle: string; chapterTitle: string; date?: string | null };

/** Tempo de leitura calculado do conteúdo real (~200 palavras/min). */
export function estimateReadingMinutes(content: string): number | null {
  const words = (content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  if (words < 40) return null;
  return Math.max(1, Math.round(words / 200));
}

type ApostilaPageRow = {
  id: string;
  title: string;
  content: string;
  position: number;
  updated_at?: string | null;
  created_at?: string | null;
  saved_date?: string | null;
};

type ApostilaPageProgress = Record<string, "in_progress" | "completed">;

function getLocalPageProgress(userId: string, apostilaId: string): ApostilaPageProgress {
  try {
    return JSON.parse(localStorage.getItem(`apostila_page_progress_${userId}_${apostilaId}`) || '{}');
  } catch {
    return {};
  }
}

function saveLocalPageProgress(userId: string, apostilaId: string, pageKey: string, status: "in_progress" | "completed") {
  const progress = getLocalPageProgress(userId, apostilaId);
  progress[pageKey] = status;
  localStorage.setItem(`apostila_page_progress_${userId}_${apostilaId}`, JSON.stringify(progress));
}

function buildPagesModule(apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): ModuleT | null {
  if (pages.length === 0) return null;

  return {
    id: `pages-module-${apostilaId}`,
    title: 'Páginas da apostila',
    description: 'Conteúdo criado no editor de páginas',
    order_index: Number.MAX_SAFE_INTEGER,
    estimated_minutes: null,
    chapters: [{
      id: `pages-chapter-${apostilaId}`,
      title: 'Conteúdo adicional',
      summary: null,
      order_index: Number.MAX_SAFE_INTEGER,
      estimated_minutes: null,
      lessons: pages.map((page, index) => ({
        id: `page:${page.id}`,
        title: getPageDisplayTitle(page.title, `Página ${index + 1}`),
        order_index: page.position ?? index,
        estimated_minutes: null,
        difficulty: null,
        content_status: 'ready',
        progress_status: pageProgress[page.id] || null,
        bookmarked: false,
        content_md: page.content || '',
        saved_date: getApostilaPageSavedDate(page),
      })),
    }],
  };
}

function buildTreeFromPages(apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): Tree {
  const pagesModule = buildPagesModule(apostilaId, pages, pageProgress);
  return {
    apostila_id: apostilaId,
    modules: pagesModule ? [pagesModule] : [],
  };
}

export function shouldRestoreRootContent(
  mainContent: string,
  savedPages: ApostilaPageRow[],
  treeLessonContents: string[] = [],
): boolean {
  const normalizedMain = normalizeContentForComparison(mainContent);
  if (!normalizedMain || isPlaceholderPageContent(mainContent)) return false;

  const existingContents = [
    ...savedPages.map((page) => page.content || ''),
    ...treeLessonContents,
  ];

  const rootIsAlreadyRepresented = existingContents.some((content) => {
    const normalized = normalizeContentForComparison(content);
    return normalized === normalizedMain || normalized.includes(normalizedMain);
  });

  // Páginas parciais nunca devem esconder o material integral. O limiar antigo
  // de 25% fazia uma apostila recém-importada parecer incompleta quando algumas
  // páginas já haviam sido criadas no editor. Só omitimos a raiz se ela já está
  // integralmente presente em uma página ou lição estruturada.
  return !rootIsAlreadyRepresented;
}

export function mergePagesIntoTree(tree: Tree, apostilaId: string, pages: ApostilaPageRow[], pageProgress: ApostilaPageProgress = {}): Tree {
  const usablePages = pages.filter((page) => !isPlaceholderPageContent(page.content || '') && !isTestPageTitle(page.title || ''));
  const prunedTree: Tree = {
    ...tree,
    modules: tree.modules
      .map((module) => ({
        ...module,
        chapters: module.chapters
          .map((chapter) => ({
            ...chapter,
            lessons: chapter.lessons.filter((lesson) => {
              const lessonContent = lesson.content_md || '';
              const lessonLength = normalizeContentForComparison(lessonContent).length;
              return !usablePages.some((page) => {
                const pageLength = normalizeContentForComparison(page.content || '').length;
                return pageLength > lessonLength
                  && isSubstantialDuplicateContent(lessonContent, page.content || '');
              });
            }),
          }))
          .filter((chapter) => chapter.lessons.length > 0),
      }))
      .filter((module) => module.chapters.length > 0),
  };

  const existingKeys = prunedTree.modules
    .flatMap((module) => module.chapters.flatMap((chapter) => chapter.lessons))
    .map((lesson) => normalizeContentForComparison(lesson.content_md || ''))
    .filter(Boolean);

  // Quando duas páginas guardam versões diferentes da mesma aula (ex.: uma
  // reedição ampliada salva depois), sempre prevalece a versão mais completa.
  const distinctPages = usablePages.reduce<ApostilaPageRow[]>((acc, page) => {
    const key = normalizeContentForComparison(page.content || '');
    if (!key) return acc;
    if (existingKeys.some((existing) => existing === key || isSubstantialDuplicateContent(existing, key))) {
      return acc;
    }

    const duplicateIndex = acc.findIndex((saved) =>
      isSubstantialDuplicateContent(saved.content || '', page.content || ''),
    );
    if (duplicateIndex === -1) {
      acc.push(page);
      return acc;
    }

    const savedLength = normalizeContentForComparison(acc[duplicateIndex].content || '').length;
    if (key.length > savedLength) acc[duplicateIndex] = page;
    return acc;
  }, []);
  const pagesModule = buildPagesModule(apostilaId, distinctPages, pageProgress);
  if (!pagesModule) return prunedTree;

  // O RPC pode retornar módulos estruturados e também existir conteúdo criado
  // pelo editor em apostila_pages. Só anexamos páginas que ainda não estão na árvore.
  const alreadyIncluded = prunedTree.modules.some((module) => module.id === pagesModule.id);
  if (alreadyIncluded) return prunedTree;

  return {
    ...prunedTree,
    modules: [...prunedTree.modules, pagesModule],
  };
}


function flatten(tree: Tree): FlatLesson[] {
  const out: FlatLesson[] = [];
  const seenContent = new Set<string>();
  const keptContents: string[] = [];
  for (const m of tree.modules) {
    for (const c of m.chapters) {
      for (const l of c.lessons) {
        if (isTestPageTitle(l.title || '')) continue;
        const contentKey = normalizeContentForComparison(l.content_md || '');
        if (contentKey && seenContent.has(contentKey)) continue;
        // Duplicação entre partes (Redes NP1/NP2, Unity, Cartesiano 3x):
        // parte cujo conteúdo já está integralmente numa parte anterior
        // não se repete na rolagem — sem apagar dado nenhum.
        if (contentKey.length >= 200 && keptContents.some((kept) => isSubstantialDuplicateContent(kept, contentKey))) continue;
        if (contentKey) { seenContent.add(contentKey); keptContents.push(contentKey); }
        const dateMatch = l.saved_date || extractChronologyDates(l.title)[0] || extractChronologyDates(l.content_md)[0] || null;
        out.push({ ...l, title: fixKnownAccents(l.title), moduleTitle: fixKnownAccents(m.title), chapterTitle: fixKnownAccents(c.title), date: dateMatch });

      }
    }
  }
  return out;
}

export default function ApostilaReaderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [apostilaTitle, setApostilaTitle] = useState<string>("");
  const [apostilaStatus, setApostilaStatus] = useState<string>("liberada");
  const [hasInconsistency, setHasInconsistency] = useState(false);

  const [tree, setTree] = useState<Tree | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [loadingTree, setLoadingTree] = useState(true);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [reloadAttempt, setReloadAttempt] = useState(0);

  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const { user } = useAuth();
  const { data: profile } = useUserProfile(user?.id);

  const [lessonContent, setLessonContent] = useState<string>("");
  const [lessonLoading, setLessonLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [activeSelection, setActiveSelection] = useState<{ text: string; position: any } | null>(null);
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [notes, setNotes] = useState<any[]>([]);
  const [marksOpen, setMarksOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [focusSeconds, setFocusSeconds] = useState(0);
  useEffect(() => {
    if (!focusMode) return;
    const t = window.setInterval(() => setFocusSeconds((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [focusMode]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const { playSound } = useSoundEffects();

  useEffect(() => {
    if (soundEnabled) {
      if (focusMode) playSound('focus-enter');
      else playSound('focus-exit');
    }
  }, [focusMode, soundEnabled]);
  const contentRef = useRef<HTMLDivElement>(null);
  // Modo contínuo: apostila inteira numa rolagem só, renderizando as partes
  // progressivamente conforme o aluno desce (100+ seções não pesam de uma vez).
  const [visibleParts, setVisibleParts] = useState(3);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const skipTopScrollRef = useRef(false);
  // Enquanto restaura a posição salva, a rolagem programática não pode
  // gravar fração menor por cima da salva nem voltar ao topo.
  const restoringScrollRef = useRef(false);
  const scrollSpyRafRef = useRef<number | null>(null);
  const progressSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedProgressRef = useRef<Set<string>>(new Set());
  const [fetchedContents, setFetchedContents] = useState<Record<string, string>>({});
  const [quickExercises, setQuickExercises] = useState<QuickExercise[]>([]);
  // Progresso pela rolagem no modo contínuo (parte mais longe já vista).
  const [scrollViewedParts, setScrollViewedParts] = useState(0);
  const [scrollFraction, setScrollFraction] = useState(0);
  const queryClient = useQueryClient();


  // Load apostila + tree
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoadingTree(true);
      setReaderError(null);
      try {
      const [{ data: ap, error: apostilaError }, { data: rpcData, error: rpcError }, { data: auditLogs }] = await Promise.all([
        supabase.from("apostilas").select("title, semester, published, status, content").eq("id", id).maybeSingle(),
        supabase.rpc("get_apostila_reader_tree", { _apostila_id: id }),
        supabase.from("audit_logs").select("id").eq("resource_id", id).eq("event_type", "apostila_date_inconsistency").limit(1)
      ]);

      if (apostilaError) throw apostilaError;
      if (rpcError) console.warn('[ApostilaReader] Estrutura indisponível; usando conteúdo salvo.', rpcError);

      let { data: pageRows, error: pagesError } = await (supabase.from("apostila_pages" as any) as any)
        .select("id, title, content, position, saved_date, updated_at, created_at")
        .eq("apostila_id", id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (pagesError && isMissingApostilaPageSavedDateColumn(pagesError)) {
        ({ data: pageRows, error: pagesError } = await (supabase.from("apostila_pages" as any) as any)
          .select("id, title, content, position, updated_at, created_at")
          .eq("apostila_id", id)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }));
      }
      if (pagesError) {
        // As páginas são uma fonte complementar. Uma oscilação nessa consulta
        // não pode apagar a árvore/RPC nem o conteúdo principal da apostila.
        console.warn('[ApostilaReader] Páginas indisponíveis; mantendo as demais fontes.', pagesError);
        pageRows = [];
      }

      if (cancelled) return;

      // Anti-collision check for pages with same position
      const sanitizedPages = sortApostilaPagesChronologically((pageRows || []).map((p: any, idx: number) => ({
        ...p,
        position: p.position ?? idx,
        saved_date: getApostilaPageSavedDate(p),
      })));
      
      console.log(`[ApostilaReader] Apostila info:`, ap);
      
      setApostilaTitle(fixKnownAccents((ap?.title as string) || "Apostila"));
      setApostilaStatus((ap as any)?.status || (ap?.published ? 'liberada' : 'bloqueada'));
      setHasInconsistency((auditLogs?.length || 0) > 0);
      
      if (ap?.status === 'em_manutencao') {
        toast.info("Material em revisão", {
          description: "Este conteúdo está sendo re-organizado para melhor leitura.",
          duration: 5000
        });
      }


      const rpcTree = (!rpcError && rpcData as unknown as Tree) || { apostila_id: id, modules: [] };
      const mainContent = typeof ap?.content === 'string' ? ap.content.trim() : '';
      const savedPages = sanitizedPages as ApostilaPageRow[];
      const contentPages = [...savedPages];
      if (shouldRestoreRootContent(mainContent, savedPages)) {
        contentPages.unshift({
          id: `main-${id}`,
          title: (ap?.title as string) || 'Conteúdo completo',
          content: mainContent,
          position: -1,
        });
      }
      let pageProgress: ApostilaPageProgress = {};
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user?.id) {
        pageProgress = getLocalPageProgress(authData.user.id, id);
        const { data: progressRows, error: pageProgressError } = await (supabase.from("apostila_page_progress" as any) as any)
          .select("page_key, status")
          .eq("user_id", authData.user.id)
          .eq("apostila_id", id);
        if (pageProgressError) {
          console.warn('[ApostilaReader] Progresso das páginas indisponível.', pageProgressError);
        } else {
          pageProgress = {
            ...pageProgress,
            ...Object.fromEntries(
              (progressRows || []).map((row: { page_key: string; status: "in_progress" | "completed" }) => [row.page_key, row.status]),
            ),
          };
        }
      }

      const t = contentPages.length > 0
        ? mergePagesIntoTree(rpcTree, id, contentPages, pageProgress)
        : (rpcTree.modules?.length > 0 ? rpcTree : buildTreeFromPages(id, contentPages, pageProgress));

      if (rpcTree.modules?.length === 0 && savedPages.length === 0) {
        console.warn(`[ApostilaReader] No structured lessons or saved pages found for ${id}.`);
      }

      setTree(t);
      // Snapshot offline (IndexedDB) do que foi carregado de verdade.
      if (authData?.user?.id) {
        void saveApostilaOffline(authData.user.id, id, fixKnownAccents((ap?.title as string) || 'Apostila'), JSON.stringify(t)).then((ok) => { if (ok) setOfflineReady(true); });
      }
      const flat = flatten(t);
      
      // Retomar de onde parou: primeira in_progress ou primeira sem progresso
      const requestedLesson = searchParams.get("lesson");
      // Sem pedido explícito nem progresso: abrir no início (primeira lição
      // estruturada; páginas de "Conteúdo adicional" ficam no fim da árvore).
      const resume =
        flat.find((l) => l.id === requestedLesson) ||
        flat.find((l) => l.progress_status === "in_progress") ||
        flat[0];
      if (resume) {
        setSelectedLessonId(resume.id);
        const resumeIdx = flat.findIndex((l) => l.id === resume.id);
        if (resumeIdx > 0) {
          // Modo contínuo: já renderiza até a parte retomada e rola até ela.
          setVisibleParts(Math.max(3, resumeIdx + 1));
          skipTopScrollRef.current = true;
          setTimeout(() => {
            document.getElementById(`parte-${resume.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`)
              ?.scrollIntoView({ block: 'start' });
          }, 350);
        }
      }
      // Abrir uma apostila nunca deve ocultar silenciosamente páginas de outras
      // datas. O filtro só é aplicado quando a URL contém ?date=AAAA-MM-DD.
      setSelectedDate(resolveApostilaDateFilter(searchParams.get('date')));

      } catch (error) {
        if (cancelled) return;
        console.error('[ApostilaReader] Falha ao carregar:', error);
        // Sem conexão: usa o snapshot baixado neste aparelho, se existir.
        const { data: offlineAuth } = await supabase.auth.getUser().catch(() => ({ data: null } as any));
        const snapshot = offlineAuth?.user?.id ? await loadApostilaOffline(offlineAuth.user.id, id) : null;
        if (snapshot && !cancelled) {
          try {
            const offlineTree = JSON.parse(snapshot.payload) as Tree;
            setTree(offlineTree);
            setApostilaTitle(snapshot.title);
            const offlineFlat = flatten(offlineTree);
            if (offlineFlat[0]) setSelectedLessonId(offlineFlat[0].id);
            toast.info('Você está offline: mostrando a apostila baixada neste aparelho.');
            return;
          } catch { /* snapshot inválido: cai no erro normal */ }
        }
        setTree(null);
        setReaderError('Não foi possível carregar o material agora. Tente novamente ou abra o leitor clássico.');
      } finally {
        if (!cancelled) setLoadingTree(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, searchParams, reloadAttempt]);

  // Leitura ativa: exercícios reais da apostila (sem gabarito no cliente;
  // correção só pela RPC check_exercise_answer).
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("exercises")
        .select("id, question, options, sort_order, type, question_type")
        .eq("apostila_id", id)
        .order("sort_order", { ascending: true })
        .limit(60);
      if (cancelled) return;
      const usable = (data || [])
        .filter((row: any) => Array.isArray(row.options) && row.options.length >= 2
          && row.type !== 'essay' && row.question_type !== 'essay')
        .map((row: any) => ({
          id: row.id as string,
          question: String(row.question || ''),
          options: (row.options as unknown[]).map((o) => String(o)),
        }))
        .filter((e) => e.question.trim().length > 0);
      setQuickExercises(usable);
    })();
    return () => { cancelled = true; };
  }, [id]);

  const flat = useMemo(() => (tree ? flatten(tree) : []), [tree]);

  // Deep-link de seção (?section=slug, vindo da busca global): expande as
  // partes e rola até o título correspondente quando ele renderizar.
  useEffect(() => {
    const section = searchParams.get('section');
    if (!section || flat.length === 0) return;
    setVisibleParts(flat.length);
    const timer = setTimeout(() => {
      const target = document.querySelector(`[id$="-${section}"]`)
        || [...document.querySelectorAll('h1,h2,h3,h4')].find((h) =>
          (h.textContent || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-').includes(section));
      target?.scrollIntoView({ block: 'start' });
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat.length]);
  
  // Retomar leitura: grava última leitura (card Continue ordena por ela)
  // e restaura a rolagem na fração salva ao reabrir, sem deep-link.
  // A restauração repete até a altura estabilizar: o conteúdo chega
  // progressivo (fetch das partes, imagens, fórmulas) e aplicar a fração
  // na altura inicial deixava o aluno perto do topo. A rolagem suave do
  // contêiner (scroll-smooth) também brigava com a posição programática.
  const restoredScrollRef = useRef<string | null>(null);
  useEffect(() => {
    if (!id || !user?.id || !apostilaTitle || flat.length === 0) return;
    let cleanup: (() => void) | undefined;
    try {
      const key = `apostila_last_read_${user.id}`;
      const prev = JSON.parse(localStorage.getItem(key) || 'null');
      const fromLastRead = prev?.id === id ? Number(prev.fraction || 0) : 0;
      const fromFraction = Number(
        localStorage.getItem(`apostila_scroll_fraction_${user.id}_${id}`) || 0,
      );
      const fraction = Math.max(fromLastRead, fromFraction);
      localStorage.setItem(key, JSON.stringify({
        id, title: apostilaTitle, fraction, at: new Date().toISOString(),
      }));
      // ?lesson=page:main-... é como o card Continue abre a própria
      // apostila — não é deep-link para outra parte, então a fração
      // salva restaura mesmo com lesson. Só ?section= (busca/índice)
      // tem destino explícito e pula a restauração.
      if (restoredScrollRef.current !== id && fraction > 0.02
        && !searchParams.get('section')) {
        restoredScrollRef.current = id;
        skipTopScrollRef.current = true;
        restoringScrollRef.current = true;
        setVisibleParts(flat.length);
        const startedAt = Date.now();
        let lastHeight = -1;
        let stableChecks = 0;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          restoringScrollRef.current = false;
          const c = contentRef.current;
          if (c) c.style.scrollBehavior = '';
          window.clearInterval(timer);
          c?.removeEventListener('pointerdown', finish);
          c?.removeEventListener('wheel', finish);
          c?.removeEventListener('touchstart', finish);
        };
        const timer = window.setInterval(() => {
          const c = contentRef.current;
          if (!c) return;
          // Sem animação durante a restauração: posição exata, já.
          c.style.scrollBehavior = 'auto';
          const max = c.scrollHeight - c.clientHeight;
          if (max > 0) c.scrollTop = fraction * max;
          stableChecks = c.scrollHeight === lastHeight ? stableChecks + 1 : 0;
          lastHeight = c.scrollHeight;
          const elapsed = Date.now() - startedAt;
          // Altura estável por ~1s (e pelo menos 1,5s de render) ou teto
          // de 20s: reaplica a fração na altura final e encerra.
          if ((elapsed > 1500 && stableChecks >= 4) || elapsed > 20000) {
            if (max > 0) c.scrollTop = fraction * max;
            finish();
          }
        }, 250);
        // Gesto do aluno cancela a restauração na hora.
        const c0 = contentRef.current;
        c0?.addEventListener('pointerdown', finish, { passive: true });
        c0?.addEventListener('wheel', finish, { passive: true });
        c0?.addEventListener('touchstart', finish, { passive: true });
        cleanup = finish;
      }
    } catch { /* sem storage */ }
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id, apostilaTitle, flat.length]);

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    flat.forEach(l => {
      if (l.date) dates.add(l.date);
    });
    return Array.from(dates).sort();
  }, [flat]);

  const filteredFlat = useMemo(() => {
    if (selectedDate === "all") return flat;
    const filtered = flat.filter(l => l.date === selectedDate || !l.date); // Mostra o conteúdo da data ou sem data (geral)
    // Filtro de data nunca pode esvaziar o leitor: sem resultado, volta tudo.
    return filtered.length > 0 ? filtered : flat;
  }, [flat, selectedDate]);

  // A lição aberta vem da lista completa: filtrar por data (ou abrir pelo
  // índice uma lição de outra data) não pode sumir com o conteúdo exibido.
  const currentLesson =
    flat.find((l) => l.id === selectedLessonId) ?? filteredFlat[0] ?? null;
  const navigationFlat = filteredFlat.some((l) => l.id === currentLesson?.id)
    ? filteredFlat
    : flat;
  const currentIndex = navigationFlat.findIndex((l) => l.id === currentLesson?.id);
  const prevLesson = currentIndex > 0 ? navigationFlat[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < navigationFlat.length - 1 ? navigationFlat[currentIndex + 1] : null;

  const partAnchorId = (lessonId: string) => `parte-${lessonId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  // Navegação por âncora dentro da rolagem contínua (índice, barra, setas).
  const goToLesson = (lessonId: string) => {
    const idx = navigationFlat.findIndex((l) => l.id === lessonId);
    if (idx >= 0) setVisibleParts((v) => Math.max(v, idx + 1));
    skipTopScrollRef.current = true;
    setSelectedLessonId(lessonId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(partAnchorId(lessonId))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  // Renderização progressiva: sentinela perto do fim libera mais partes.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleParts((v) => Math.min(v + 3, navigationFlat.length));
        }
      },
      { root: contentRef.current, rootMargin: '1200px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [navigationFlat.length, visibleParts]);

  // Busca conteúdo das partes visíveis que vieram sem content_md na árvore.
  useEffect(() => {
    const missing = navigationFlat
      .slice(0, visibleParts)
      .filter((l) => !l.content_md && !l.id.startsWith('page:') && fetchedContents[l.id] === undefined);
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('apostila_lessons')
        .select('id, content_md')
        .in('id', missing.map((l) => l.id));
      if (cancelled) return;
      setFetchedContents((prev) => {
        const next = { ...prev };
        for (const l of missing) next[l.id] = '';
        for (const row of data || []) next[row.id] = (row.content_md as string) || '';
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [navigationFlat, visibleParts, fetchedContents]);

  // Progresso acompanha a rolagem: a parte no topo vira a atual (sem pular a tela).
  const handleContentScroll = () => {
    if (scrollSpyRafRef.current !== null) return;
    scrollSpyRafRef.current = requestAnimationFrame(() => {
      scrollSpyRafRef.current = null;
      const container = contentRef.current;
      if (!container) return;
      const sections = container.querySelectorAll<HTMLElement>('[data-part-lesson-id]');
      let current: string | null = null;
      let viewed = 0;
      sections.forEach((el, idx) => {
        if (el.getBoundingClientRect().top <= 180) {
          current = el.dataset.partLessonId || current;
          viewed = idx + 1;
        }
      });
      // Fim da rolagem = viu tudo que está renderizado.
      const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 8;
      if (atBottom) viewed = Math.max(viewed, sections.length);
      if (viewed > 0) {
        setScrollViewedParts((v) => Math.max(v, viewed));
        // Grava progresso da rolagem contínua: partes vistas viram
        // in_progress (a última, completed ao chegar no fim) para o card
        // do dashboard refletir a leitura, não ficar 0%.
        if (restoringScrollRef.current) return;
        if (progressSaveTimerRef.current) clearTimeout(progressSaveTimerRef.current);
        const viewedSnapshot = viewed;
        const atBottomSnapshot = atBottom;
        progressSaveTimerRef.current = setTimeout(async () => {
          const { data: auth } = await supabase.auth.getUser();
          const uid = auth?.user?.id;
          if (!uid || !id) return;
          const rows: Array<Record<string, string>> = [];
          navigationFlat.slice(0, viewedSnapshot).forEach((lesson, idx) => {
            const status = atBottomSnapshot && idx === viewedSnapshot - 1 ? 'completed' : 'in_progress';
            const key = `${lesson.id}:${status}`;
            if (savedProgressRef.current.has(key)) return;
            savedProgressRef.current.add(key);
            if (lesson.id.startsWith('page:')) {
              rows.push({ user_id: uid, apostila_id: id, page_key: lesson.id.slice(5), status });
              saveLocalPageProgress(uid, id, lesson.id.slice(5), status as 'in_progress' | 'completed');
            }
          });
          if (rows.length > 0) {
            await (supabase.from('apostila_page_progress' as any) as any).upsert(rows);
          }
          const lessonRows = navigationFlat.slice(0, viewedSnapshot)
            .filter((lesson) => !lesson.id.startsWith('page:'))
            .map((lesson, idx) => ({
              user_id: uid,
              lesson_id: lesson.id,
              status: atBottomSnapshot && idx === viewedSnapshot - 1 ? 'completed' : 'in_progress',
            }));
          if (lessonRows.length > 0) {
            await supabase.from('apostila_lesson_progress').upsert(lessonRows as any);
          }
          // Fração rolada da apostila (card Continue): apostila de 1 parte
          // com muitas seções não reflete em partes vistas. Best-effort:
          // se a coluna ainda não existir (migration pendente), ignora.
          const fraction = (() => {
            const c = contentRef.current;
            if (!c) return 0;
            const max = c.scrollHeight - c.clientHeight;
            return max > 0 ? Math.min(1, Math.max(0, c.scrollTop / max)) : 0;
          })();
          if (fraction > 0) {
            const currentLesson = navigationFlat[Math.min(viewedSnapshot, navigationFlat.length) - 1];
            if (currentLesson?.id.startsWith('page:')) {
              await (supabase.from('apostila_page_progress' as any) as any)
                .upsert({
                  user_id: uid, apostila_id: id,
                  page_key: currentLesson.id.slice(5),
                  status: atBottomSnapshot ? 'completed' : 'in_progress',
                  scroll_fraction: fraction,
                })
                .then(() => undefined, () => undefined);
            }
            try {
              localStorage.setItem(`apostila_scroll_fraction_${uid}_${id}`, String(fraction));
              localStorage.setItem(`apostila_last_read_${uid}`, JSON.stringify({
                id, title: apostilaTitle, fraction, at: new Date().toISOString(),
              }));
            } catch { /* sem storage */ }
          }
          queryClient.invalidateQueries();
        }, 800);
      }
      const maxScroll = container.scrollHeight - container.clientHeight;
      setScrollFraction(maxScroll > 0 ? Math.min(1, Math.max(0, container.scrollTop / maxScroll)) : 0);
      if (current && current !== selectedLessonId) {
        skipTopScrollRef.current = true;
        setSelectedLessonId(current);
      }
    });
  };

  const handleDateFilterChange = (date: string) => {
    setSelectedDate(date);
    if (date === "all") return;
    const matches = flat.filter(l => l.date === date || !l.date);
    // Ao filtrar, abre a primeira lição daquela data em vez de deixar a
    // tela vazia quando a lição atual é de outra data.
    if (matches.length > 0 && !matches.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(matches[0].id);
    }
  };


  const totalLessons = flat.length;
  const dbCompletedLessons = flat.filter((l) => l.progress_status === "completed").length;
  // Lateral acompanha a rolagem: mostra o maior entre concluído no banco e já visto.
  const completedLessons = Math.min(totalLessons, Math.max(dbCompletedLessons, scrollViewedParts));
  // 1 parte só: progresso é a fração rolada, não 100% ao abrir.
  const progressPct = totalLessons === 1
    ? Math.max(Math.round((dbCompletedLessons / 1) * 100) === 100 ? 100 : 0, Math.round(scrollFraction * 100))
    : totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  // Carregar conteúdo da lição + nota + marcar em_progresso
  useEffect(() => {
    if (!selectedLessonId) {
      setLessonContent("");
      return;
    }
    let cancelled = false;
    (async () => {
      setLessonLoading(true);
      try {

      // Páginas criadas pelo editor ficam em apostila_pages e usam IDs sintéticos
      // no fallback do leitor; não devem ser consultadas em apostila_lessons.
      if (selectedLessonId.startsWith('page:')) {
        setLessonContent(currentLesson?.content_md || '');
        const { data: pageUserData } = await supabase.auth.getUser();
        const pageUserId = pageUserData?.user?.id;
        if (pageUserId) {
          setNoteText(localStorage.getItem(`apostila_page_note_${pageUserId}_${selectedLessonId.slice(5)}`) || '');
          const pageStatus = currentLesson?.progress_status === "completed" ? "completed" : "in_progress";
          const { error: pageProgressError } = await (supabase.from("apostila_page_progress" as any) as any).upsert(
            {
              user_id: pageUserId,
              apostila_id: id,
              page_key: selectedLessonId.slice(5),
              status: pageStatus,
              completed_at: pageStatus === "completed" ? new Date().toISOString() : null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,apostila_id,page_key" },
          );
          if (pageProgressError) console.warn('[ApostilaReader] Progresso salvo localmente.', pageProgressError);
          saveLocalPageProgress(pageUserId, id, selectedLessonId.slice(5), pageStatus);
          setTree((t) => updateLessonInTree(t, selectedLessonId, (lesson) => ({
            ...lesson,
            progress_status: lesson.progress_status === "completed" ? "completed" : "in_progress",
          })));
        }
        if (!skipTopScrollRef.current && !restoringScrollRef.current) contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        skipTopScrollRef.current = false;
        return;
      }

      const { data: lesson } = await supabase
        .from("apostila_lessons")
        .select("content_md")
        .eq("id", selectedLessonId)
        .maybeSingle();
      if (cancelled) return;
      setLessonContent((lesson?.content_md as string) || currentLesson?.content_md || "");
      // Nota do aluno
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (userId) {
        const { data: note } = await supabase
          .from("apostila_lesson_notes")
          .select("body")
          .eq("user_id", userId)
          .eq("lesson_id", selectedLessonId)
          .maybeSingle();
        if (!cancelled) setNoteText((note?.body as string) || "");
        // Marca como em progresso (upsert)
        await supabase.from("apostila_lesson_progress").upsert(
          {
            user_id: userId,
            lesson_id: selectedLessonId,
            status:
              currentLesson?.progress_status === "completed" ? "completed" : "in_progress",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,lesson_id" },
        );
        setTree((t) => updateLessonInTree(t, selectedLessonId, (l) => ({
          ...l,
          progress_status: l.progress_status === "completed" ? "completed" : "in_progress",
        })));
      }
      if (!skipTopScrollRef.current && !restoringScrollRef.current) contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      skipTopScrollRef.current = false;
      } catch (error) {
        if (!cancelled) {
          console.error('[ApostilaReader] Falha ao carregar a lição:', error);
          setLessonContent(currentLesson?.content_md || '');
          toast.error('A conexão falhou, mas exibimos a versão salva quando disponível.');
        }
      } finally {
        if (!cancelled) setLessonLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLessonId]);

  useEffect(() => {
    if (!selectedLessonId || !user) return;
    supabase.from("student_notes" as any)
      .select("*")
      .eq("apostila_id", id)
      .eq("user_id", user.id)
      .then(({ data }) => {
        if (data) setNotes(data);
      });
  }, [selectedLessonId, user, id]);

  // Atalhos ← →
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName || "")) return;
      if (e.key === "ArrowLeft" && prevLesson) goToLesson(prevLesson.id);
      if (e.key === "ArrowRight" && nextLesson) goToLesson(nextLesson.id);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [prevLesson, nextLesson]);

  async function toggleComplete() {
    if (!selectedLessonId || !currentLesson) return;
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return;
    const nextStatus = currentLesson.progress_status === "completed" ? "in_progress" : "completed";
    if (selectedLessonId.startsWith('page:')) {
      const { error } = await (supabase.from("apostila_page_progress" as any) as any).upsert(
        {
          user_id: userId,
          apostila_id: id,
          page_key: selectedLessonId.slice(5),
          status: nextStatus,
          completed_at: nextStatus === "completed" ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,apostila_id,page_key" },
      );
      saveLocalPageProgress(userId, id, selectedLessonId.slice(5), nextStatus);
      if (error) console.warn('[ApostilaReader] Conclusão salva neste dispositivo.', error);
      setTree((t) => updateLessonInTree(t, selectedLessonId, (l) => ({
        ...l,
        progress_status: nextStatus as "completed" | "in_progress",
      })));
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats', userId] });
      queryClient.invalidateQueries({ queryKey: ['apostilas', 'list'] });
      toast.success(nextStatus === "completed" ? "Página concluída" : "Página marcada como em progresso", {
        description: error ? 'O estado foi salvo neste dispositivo.' : undefined,
      });
      return;
    }
    await supabase.from("apostila_lesson_progress").upsert(
      {
        user_id: userId,
        lesson_id: selectedLessonId,
        status: nextStatus,
        completed_at: nextStatus === "completed" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,lesson_id" },
    );
    setTree((t) => updateLessonInTree(t, selectedLessonId, (l) => ({
      ...l,
      progress_status: nextStatus as "completed" | "in_progress",
    })));

    // Invalida cache para atualizar progresso no dashboard
    queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats', userId] });
    queryClient.invalidateQueries({ queryKey: ['apostilas', 'list'] });

    toast.success(nextStatus === "completed" ? "Lição concluída" : "Marcada como em progresso");

    if (nextStatus === "completed" && nextLesson) {
      setTimeout(() => goToLesson(nextLesson.id), 400);
    }
  }

  async function toggleBookmark() {
    if (!selectedLessonId || !currentLesson) return;
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return;
    if (selectedLessonId.startsWith('page:')) {
      setTree((t) => updateLessonInTree(t, selectedLessonId, (l) => ({
        ...l,
        bookmarked: !l.bookmarked,
      })));
      return;
    }
    if (currentLesson.bookmarked) {
      await supabase
        .from("apostila_lesson_bookmarks")
        .delete()
        .eq("user_id", userId)
        .eq("lesson_id", selectedLessonId);
    } else {
      await supabase
        .from("apostila_lesson_bookmarks")
        .insert({ user_id: userId, lesson_id: selectedLessonId });
    }
    setTree((t) => updateLessonInTree(t, selectedLessonId, (l) => ({
      ...l,
      bookmarked: !l.bookmarked,
    })));
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSel = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().length >= 3 && contentRef.current?.contains(sel.anchorNode)) {
          handleSelection();
        }
      }, 250);
    };
    document.addEventListener('selectionchange', onSel);
    return () => { document.removeEventListener('selectionchange', onSel); if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelection = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setActiveSelection({
        text: selection.toString().trim(),
        position: { top: rect.top + window.scrollY, left: rect.left + window.scrollX }
      });
      setShowNoteEditor(true);
    }
  };

  async function saveNote() {
    if (!selectedLessonId) return;
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return;
    setNoteSaving(true);

    const payload: any = {
      user_id: userId,
      apostila_id: id,
      chapter_id: selectedLessonId.startsWith('page:') ? null : selectedLessonId,
      content: noteText,
      context_text: activeSelection?.text || null,
      position_data: activeSelection?.position || null,
    };

    const { error } = await supabase.from("student_notes" as any).insert([payload]);
    
    setNoteSaving(false);
    if (error) {
      console.error("Erro ao salvar nota:", error);
      toast.error("Não foi possível salvar a nota");
    } else {
      toast.success("Nota fixada com sucesso!");
      setNoteText("");
      setShowNoteEditor(false);
      setActiveSelection(null);
    }
  }

  async function handleExportPDF() {
    if (!tree || isExporting) return;
    setIsExporting(true);
    const tId = toast.loading("Preparando exportação em PDF...");
    
    try {
      // Coletamos todo o conteúdo visível ou de todas as páginas da apostila
      // Dependendo da data selecionada, podemos exportar apenas o dia ou tudo
      const lessonsToExport = selectedDate === 'all' ? flat : filteredFlat;
      
      if (lessonsToExport.length === 0) {
        toast.error("Nenhum conteúdo disponível para exportação.", { id: tId });
        return;
      }

      // Concatenamos os conteúdos em Markdown para o parser
      // Mas o exportApostilaToPDF espera seções pré-parseadas.
      // Vamos emular a estrutura esperada.
      const sections = lessonsToExport.map((lesson, idx) => ({
        id: lesson.id,
        title: lesson.title,
        level: 1, // Título principal da lição
        content: lesson.content_md || ''
      }));

      // Adicionamos metadados de marca d'água no futuro se o exportador suportar,
      // por enquanto usamos a branding padrão do exportador.
      await exportApostilaToPDF({
        title: apostilaTitle,
        category: profile?.course || 'Academia',
        sections: sections,
        studentName: profile?.full_name || user?.email?.split('@')[0],
        studentRA: profile?.ra
      });

      toast.success("PDF gerado com sucesso!", { id: tId });
    } catch (error) {
      console.error("Erro ao exportar PDF:", error);
      toast.error("Falha ao gerar o arquivo PDF.", { id: tId });
    } finally {
      setIsExporting(false);
    }
  }

  // Busca dentro da apostila: título, capítulo, módulo e corpo, sem
  // exigir acento, com trecho e destaque da ocorrência.
  const [searchHighlight, setSearchHighlight] = useState("");
  useEffect(() => {
    // Partes estruturadas podem vir sem content_md na árvore: ao buscar,
    // carrega o corpo que falta para a busca enxergar a apostila inteira.
    if (!searchOpen || searchQuery.trim().length < 2) return;
    const missing = flat.filter((l) => !l.content_md && !l.id.startsWith('page:') && fetchedContents[l.id] === undefined);
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('apostila_lessons').select('id, content_md').in('id', missing.map((l) => l.id));
      if (cancelled) return;
      setFetchedContents((prev) => {
        const next = { ...prev };
        for (const l of missing) next[l.id] = '';
        for (const row of data || []) next[row.id] = (row.content_md as string) || '';
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [searchOpen, searchQuery, flat, fetchedContents]);

  const searchResults = useMemo(
    () => searchReaderParts(
      flat.map((l) => ({ ...l, content: l.content_md || fetchedContents[l.id] || '' })),
      searchQuery,
    ),
    [searchQuery, flat, fetchedContents],
  );

  // Destaque da ocorrência no corpo após navegar até a parte.
  useEffect(() => {
    if (!searchHighlight) return;
    const timer = setTimeout(() => {
      const container = contentRef.current;
      if (!container) return;
      const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const q = norm(searchHighlight.trim());
      if (q.length < 2) return;
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const text = node.textContent || '';
        const idx = norm(text).indexOf(q);
        if (idx === -1) continue;
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + q.length);
        const mark = document.createElement('mark');
        mark.className = 'reader-search-hit';
        try {
          range.surroundContents(mark);
          mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch { /* nó já repartido por outro destaque */ }
        break;
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [searchHighlight, selectedLessonId, visibleParts]);

  if (loadingTree) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background" role="status" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Carregando apostila…</p>
      </div>
    );
  }

  if (!tree || !flat || flat.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center">
        <BookOpen className="mx-auto h-12 w-12 text-primary/40 mb-6" strokeWidth={1.5} />
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          {readerError ? 'Não foi possível carregar o material' : 'Material em fase de estruturação'}
        </h1>
        <p className="mt-4 text-muted-foreground leading-relaxed">
          {readerError || 'Esta apostila ainda não possui conteúdo publicado.'}
        </p>
        <div className="mt-10 flex flex-col sm:flex-row justify-center gap-3">
          {readerError && (
            <Button variant="default" size="lg" onClick={() => setReloadAttempt((attempt) => attempt + 1)}>
              Tentar novamente
            </Button>
          )}
          <Button variant={readerError ? "outline" : "default"} size="lg" className="hover-lift" onClick={() => navigate('/dashboard')}>
            Voltar ao painel
          </Button>
          <Button variant="outline" size="lg" className="hover-lift" onClick={() => navigate(-1)}>
            Voltar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-6rem)] sm:h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-8rem)] min-h-0 w-full max-w-full bg-background text-foreground overflow-hidden flex-col md:flex-row relative">
      {(apostilaStatus === 'em_manutencao' || hasInconsistency) && (
        <div className="absolute top-0 left-0 right-0 z-[60] bg-amber-500/90 backdrop-blur-md text-black py-2 px-4 flex items-center justify-between animate-in fade-in slide-in-from-top duration-500">
          <div className="flex items-center gap-2 overflow-hidden">
            <ShieldAlert className="h-4 w-4 shrink-0 animate-pulse" />
            <span className="text-[11px] font-black uppercase tracking-wider truncate">
              {apostilaStatus === 'em_manutencao' 
                ? "Este conteúdo está passando por uma revisão de qualidade."
                : "Inconsistência cronológica detectada. Aguarde a correção do instrutor."}
            </span>
          </div>
          <Badge variant="outline" className="border-black/20 text-[9px] font-bold bg-white/20 whitespace-nowrap ml-2">
            MODO DE LEITURA RESTRITO
          </Badge>
        </div>
      )}
      {/* Sidebar TOC — desktop */}

      <aside
        className={cn(
          "hidden md:flex md:w-[320px] shrink-0 border-r border-border/60 bg-card/50 flex-col transition-all duration-500",
          focusMode && "md:w-0 md:opacity-0 md:pointer-events-none border-none"
        )}
      >
        <SidebarInner
          apostilaTitle={apostilaTitle}
          tree={tree}
          selectedLessonId={selectedLessonId}
          onSelect={(lid) => goToLesson(lid)}
          progressPct={progressPct}
          completedLessons={completedLessons}
          totalLessons={totalLessons}
          onBack={() => navigate('/dashboard')}
        />
      </aside>

      {/* Sidebar TOC — mobile drawer */}
      {tocOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setTocOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-[300px] max-w-[85%] bg-card border-r border-border shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <span className="font-semibold">Índice</span>
              <button aria-label="Fechar" title="Fechar" onClick={() => setTocOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarInner
              apostilaTitle={apostilaTitle}
              tree={tree}
              selectedLessonId={selectedLessonId}
              onSelect={(lid) => {
                goToLesson(lid);
                setTocOpen(false);
              }}
              progressPct={progressPct}
              completedLessons={completedLessons}
              totalLessons={totalLessons}
              onBack={() => navigate('/dashboard')}
            />
          </div>
        </div>
      )}

      {/* Top Banner Alert */}
      {(hasInconsistency || apostilaStatus === 'em_manutencao') && (
        <div className={cn(
          "shrink-0 px-4 py-2 flex items-center justify-between text-[11px] font-bold tracking-tight z-50",
          hasInconsistency ? "bg-red-500/20 text-red-400 border-b border-red-500/30" : "bg-ciano/10 text-ciano border-b border-ciano/20"
        )}>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-3 h-3" />
            <span>
              {hasInconsistency 
                ? "CRÍTICO: Este material apresenta inconsistências cronológicas e está em revisão." 
                : "INFORMAÇÃO: Este material está sendo reorganizado pela tutoria."}
            </span>
          </div>
        </div>
      )}

      {/* Main */}
      <main className="flex-1 flex min-w-0 min-h-0 flex-col">

        {/* Top bar */}
        <div className={cn(
          "sticky top-0 z-20 flex min-h-16 items-center gap-1.5 border-b border-border/60 bg-background/95 px-2 py-2 backdrop-blur sm:gap-2 sm:px-3 md:min-h-[4.5rem] md:px-5 transition-all duration-500",
          focusMode && "opacity-0 pointer-events-none -translate-y-full min-h-0 h-0 border-none"
        )}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card ring-1 ring-primary/50 shadow-[0_0_20px_hsl(var(--primary)/0.35)] sm:h-14 sm:w-14 md:h-16 md:w-16">
            <img
              src={logoOwl}
              alt="Decode Analytics Academy"
              width={128}
              height={128}
              className="h-9 w-9 object-contain sm:h-12 sm:w-12 md:h-14 md:w-14"
            />
          </span>

          <button
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent"
            onClick={() => setTocOpen(true)}
            aria-label="Abrir índice" title="Abrir índice"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <span>{currentLesson?.moduleTitle} · {currentLesson?.chapterTitle}</span>
              {currentLesson?.date && (
                <Badge variant="outline" className="h-3.5 text-[8px] py-0 border-emerald-500/30 text-emerald-500 bg-emerald-500/5">
                  Aula: {new Date(currentLesson.date + 'T12:00:00Z').toLocaleDateString('pt-BR')}
                </Badge>
              )}
            </div>
            <div className="truncate font-display text-base font-semibold flex items-center gap-3">
              <span className="truncate">{currentLesson?.title || "Selecione uma lição"}</span>
              
              {availableDates.length > 0 && (
                <div className="hidden sm:block ml-2 w-32 shrink-0">
                  <Select value={selectedDate} onValueChange={handleDateFilterChange}>
                    <SelectTrigger
                      aria-label="Filtrar aulas por data"
                      className="h-7 text-[11px] font-medium bg-card text-card-foreground border-emerald-600/50 hover:border-emerald-600 transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <SelectValue placeholder="Filtrar data" />
                      </div>
                    </SelectTrigger>
                    {/* Fundo/texto do tema (popover): legível no claro e no escuro,
                        sem fundo escuro fixo com texto escuro por cima. */}
                    <SelectContent className="bg-popover text-popover-foreground border-border shadow-lg">
                      <SelectItem value="all" className="text-xs text-popover-foreground focus:bg-accent focus:text-accent-foreground">Todas as aulas</SelectItem>
                      {availableDates.map(date => (
                        <SelectItem key={date} value={date} className="text-xs text-popover-foreground focus:bg-accent focus:text-accent-foreground">
                          {new Date(date + 'T12:00:00Z').toLocaleDateString('pt-BR')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}


            </div>

          </div>
          {/* Modo Foco visível na barra de ferramentas (não só flutuante/oculto). */}
          <button
            type="button"
            className={cn(
              "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2 text-primary hover:bg-primary/20",
              focusMode && "bg-primary/25",
            )}
            onClick={() => {
              setFocusMode(!focusMode);
              if (soundEnabled) playSound('click');
            }}
            aria-label={focusMode ? "Sair do Modo Foco" : "Modo Foco"}
            aria-pressed={focusMode}
            title={focusMode ? "Sair do Modo Foco" : "Entrar no Modo Foco"}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden text-xs font-semibold lg:inline">Modo Foco</span>
          </button>
          <button
            className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Buscar"
            title="Buscar"
          >
            <SearchIcon className="h-4.5 w-4.5" strokeWidth={1.75} />
          </button>
          <button
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent",
              currentLesson?.bookmarked && "text-primary",
            )}
            onClick={toggleBookmark}
            aria-label="Favoritar lição"
            title="Favoritar lição"
          >
            {currentLesson?.bookmarked ? (
              <BookmarkCheck className="h-4.5 w-4.5" strokeWidth={1.75} />
            ) : (
              <Bookmark className="h-4.5 w-4.5" strokeWidth={1.75} />
            )}
          </button>
          <button
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent",
              noteOpen && "bg-accent",
            )}
            onClick={() => setNoteOpen((v) => !v)}
            aria-label="Notas"
            title="Notas"
          >
            <NotebookPen className="h-4.5 w-4.5" strokeWidth={1.75} />
          </button>
          <button
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent",
              marksOpen && "bg-accent",
            )}
            onClick={() => setMarksOpen((v) => !v)}
            aria-label="Marcadores e Seções"
            title="Marcadores e Seções"
          >
            <BookmarkCheck className="h-4.5 w-4.5" strokeWidth={1.75} />
          </button>
          {offlineReady && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] text-muted-foreground" title="Esta apostila fica salva neste aparelho e abre sem internet">
              Disponível offline
            </span>
          )}
          <button
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent",
              isExporting && "animate-pulse"
            )}
            onClick={handleExportPDF}
            disabled={isExporting}
            aria-label="Exportar PDF"
            title="Exportar PDF"
          >
            {isExporting ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Download className="h-4.5 w-4.5" strokeWidth={1.75} />}
          </button>
          <Button
            size="sm"
            variant={currentLesson?.progress_status === "completed" ? "secondary" : "default"}
            onClick={toggleComplete}
            className="ml-1 hidden sm:inline-flex"
          >
            {currentLesson?.progress_status === "completed" ? (
              <>
                <Check className="mr-1.5 h-4 w-4" /> Concluída
              </>
            ) : (
              "Marcar concluída"
            )}
          </Button>
        </div>

        {searchOpen && (
          <div className="border-b border-border/60 bg-background/95 backdrop-blur px-3 py-2 md:px-6 animate-in slide-in-from-top duration-200">
            <Input
              autoFocus
              placeholder="Buscar na apostila (título ou conteúdo)..."
              className="h-10 text-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery.trim().length >= 2 && (
              searchResults.length > 0 ? (
                <div className="mt-2 max-h-64 overflow-y-auto rounded-md border">
                  <p className="border-b px-3 py-1.5 text-[11px] text-muted-foreground">
                    {searchResults.length} {searchResults.length === 1 ? 'parte encontrada' : 'partes encontradas'}
                  </p>
                  {searchResults.map((hit) => (
                    <button
                      key={hit.part.id}
                      onClick={() => {
                        setSearchHighlight(searchQuery);
                        goToLesson(hit.part.id);
                        setSearchOpen(false);
                      }}
                      className="flex w-full flex-col items-start gap-0.5 border-b px-3 py-2 text-left last:border-0 hover:bg-accent"
                    >
                      <div className="text-xs text-muted-foreground">
                        {hit.part.moduleTitle} · {hit.part.chapterTitle}
                        {hit.occurrences > 1 ? ` · ${hit.occurrences} ocorrências` : ''}
                      </div>
                      <div className="text-sm font-medium">{hit.part.title}</div>
                      {hit.snippet && (
                        <div className="text-xs text-muted-foreground line-clamp-2">
                          {hit.matchRange ? (
                            <>
                              {hit.snippet.slice(0, hit.matchRange[0])}
                              <mark className="reader-search-hit">{hit.snippet.slice(hit.matchRange[0], hit.matchRange[1])}</mark>
                              {hit.snippet.slice(hit.matchRange[1])}
                            </>
                          ) : hit.snippet}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-md border px-3 py-2 text-xs text-muted-foreground">
                  Nenhum resultado para “{searchQuery.trim()}” nesta apostila.
                </p>
              )
            )}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden relative">
          {/* Flutuante só dentro do Modo Foco (a barra some nesse modo):
              sair do foco e som, sempre visíveis. Entrar é pela barra acima. */}
          {focusMode && (
          <div className="fixed bottom-6 left-6 z-50 flex items-center gap-2">
            <span className="rounded-full border border-border bg-card px-3 py-2 text-sm font-semibold tabular-nums" aria-label="Tempo no modo foco">{String(Math.floor(focusSeconds / 60)).padStart(2, '0')}:{String(focusSeconds % 60).padStart(2, '0')}</span>
            <button
              type="button"
              onClick={() => {
                setFocusMode(false);
                if (soundEnabled) playSound('click');
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-primary border border-primary/40 backdrop-blur-md transition-all hover:bg-primary/30 opacity-100 shadow-[0_0_20px_rgba(0,240,255,0.3)]"
              aria-label="Sair do Modo Foco"
              title="Sair do Modo Foco"
            >
              <Minimize2 className="h-5 w-5" />
            </button>

            {focusMode && (
              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-primary border border-primary/40 backdrop-blur-md transition-all hover:bg-primary/30"
                title={soundEnabled ? "Desativar Sons" : "Ativar Sons"}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}
          </div>
          )}

          <div
            ref={contentRef}
            onScroll={handleContentScroll}
            className={cn(
              "h-full overflow-y-auto scroll-smooth transition-all duration-500",
              focusMode && "bg-background"
            )}
          >
            <div className={cn(
              "mx-auto w-full min-w-0 break-words px-5 pt-6 pb-32 sm:px-6 md:px-10 md:py-12 transition-all duration-500 [&_img]:max-w-full [&_img]:h-auto [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_iframe]:max-w-full [&_video]:max-w-full",
              focusMode ? "max-w-3xl py-16 md:py-24" : "max-w-[70ch]"
            )}>
              {lessonLoading && navigationFlat.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16" role="status" aria-busy="true">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Carregando apostila…</p>
                </div>
              ) : (
                <>
                {navigationFlat.slice(0, visibleParts).map((lesson, partIdx) => {
                  const partContent = lesson.content_md
                    || fetchedContents[lesson.id]
                    || (lesson.id === selectedLessonId ? lessonContent : '');
                  return (
                    <section
                      key={lesson.id}
                      id={partAnchorId(lesson.id)}
                      data-part-lesson-id={lesson.id}
                      className={partIdx > 0 ? "mt-16 border-t-2 border-border pt-10 scroll-mt-4" : "scroll-mt-4"}
                    >
                      <div className="mb-4 flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 font-semibold uppercase tracking-wider text-primary">
                          Parte {partIdx + 1} de {navigationFlat.length}
                        </span>
                        {lesson.difficulty && (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="h-3.5 w-3.5" />
                            {lesson.difficulty}
                          </span>
                        )}
                        {(() => {
                          const minutes = estimateReadingMinutes(partContent) ?? lesson.estimated_minutes;
                          return minutes ? (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {minutes} min de leitura
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <h1 className="break-words font-display text-xl font-semibold leading-snug tracking-tight sm:text-3xl md:text-4xl">
                        {lesson.title}
                      </h1>
                      {lesson.date && (
                        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/30 px-3 py-1 text-xs font-medium text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" />
                          Aula de {new Date(`${lesson.date}T12:00:00`).toLocaleDateString('pt-BR')}
                        </div>
                      )}
                      <article data-allow-copy className="reader-prose mt-6 relative select-text selection:bg-cyan-500/30" onMouseUp={handleSelection} onTouchEnd={() => setTimeout(handleSelection, 60)}>
                        {partContent ? (
                          <div className="relative">
                            <ApostilaContentBoundary content={partContent} lessonTitle={lesson.title} apostilaTitle={apostilaTitle} idPrefix={`parte-${partIdx + 1}`} />
                            {lesson.id === selectedLessonId && notes.map((note) => (
                              <div
                                key={note.id}
                                className="absolute w-2 h-2 rounded-full bg-cyan-500 shadow-[0_0_8px_#00f0ff] cursor-pointer hover:scale-125 transition-transform"
                                style={{
                                  top: note.position_data?.top ? `${note.position_data.top}px` : '0',
                                  left: note.position_data?.left ? `${note.position_data.left}px` : '0'
                                }}
                                title={note.content}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toast(note.content, {
                                    description: `Citando: "${note.context_text?.substring(0, 50)}..."`
                                  });
                                }}
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="py-8 text-center text-sm text-muted-foreground">Carregando esta parte…</p>
                        )}
                      </article>
                      {partContent && (
                        <FlashcardsFromPart content={partContent} apostilaId={id || ''} userId={user?.id} />
                      )}
                      {partIdx < quickExercises.length && (
                        <QuickCheck exercise={quickExercises[partIdx]} />
                      )}
                    </section>
                  );
                })}
                {visibleParts < navigationFlat.length && (
                  <div ref={sentinelRef} className="py-10 text-center text-sm text-muted-foreground" role="status">
                    Continue rolando para ver o restante da apostila…
                  </div>
                )}
                {visibleParts >= navigationFlat.length && navigationFlat.length > 1 && (
                  <div className="mt-16 rounded-xl border border-border/70 bg-muted/30 px-4 py-5 text-center">
                    <p className="text-sm font-semibold text-foreground/90">Fim da apostila</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Você viu todas as {navigationFlat.length} partes, do começo ao fim.
                    </p>
                  </div>
                )}
              </>
            )}



            {/* Prev / Next */}
            <div className="mt-12 flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:justify-between">
              {prevLesson ? (
                <button
                  onClick={() => goToLesson(prevLesson.id)}
                  className="group flex w-full flex-1 items-center gap-3 rounded-lg border border-border/60 p-4 text-left hover:bg-accent"
                >
                  <ChevronLeft className="h-5 w-5 text-muted-foreground group-hover:text-foreground" />
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Anterior · Parte {currentIndex} de {totalLessons}
                    </div>
                    <div className="truncate font-medium">{prevLesson.title}</div>
                  </div>
                </button>
              ) : (
                <div className="flex-1" />
              )}
              {nextLesson ? (
                <button
                  onClick={() => goToLesson(nextLesson.id)}
                  className="group flex w-full flex-1 items-center justify-end gap-3 rounded-lg border border-border/60 p-4 text-right hover:bg-accent"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Próxima · Parte {currentIndex + 2} de {totalLessons}
                    </div>
                    <div className="truncate font-medium">{nextLesson.title}</div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground" />
                </button>
              ) : (
                <div className="flex-1" />
              )}
            </div>
          </div>
        </div>
      </div>
        {/* Navegação entre partes — sempre visível no celular */}
        {totalLessons > 1 && (
          <div className="shrink-0 border-t border-border/60 bg-background/95 backdrop-blur px-2 py-2 md:hidden">
            <div className="flex items-center gap-2">
              <button
                onClick={() => prevLesson && goToLesson(prevLesson.id)}
                disabled={!prevLesson}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-border/60 text-sm font-medium disabled:opacity-40"
                aria-label="Parte anterior"
              >
                <ChevronLeft className="h-4 w-4" /> Anterior
              </button>
              <button
                onClick={() => setTocOpen(true)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border/60 px-3 text-xs font-medium text-muted-foreground"
                aria-label="Abrir índice da apostila"
              >
                Parte {currentIndex + 1} de {totalLessons}
              </button>
              <button
                onClick={() => nextLesson && goToLesson(nextLesson.id)}
                disabled={!nextLesson}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-40"
                aria-label="Próxima parte"
              >
                Próxima <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

    </main>

      {/* Ella contextual: trecho selecionado vira contexto de estudos */}
      {activeSelection?.text && (
        <div className="fixed bottom-24 left-1/2 z-[70] flex -translate-x-1/2 gap-2 md:bottom-8">
          <Button
            size="sm"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('ella:open', {
                detail: {
                  prompt: `Explica este trecho da apostila "${apostilaTitle}" de um jeito simples, com um exemplo: "${activeSelection.text.slice(0, 1200)}"`,
                  contextHint: `Aluno lendo a apostila ${apostilaTitle}, parte ${currentIndex + 1} de ${totalLessons}. Escopo: estudos.`,
                },
              }));
              setActiveSelection(null);
            }}
          >
            Explicar com a Ella
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('ella:open', {
                detail: {
                  prompt: `Cria um exercício de fixação sobre este trecho da apostila "${apostilaTitle}", com 4 alternativas e só revela o gabarito depois que eu responder: "${activeSelection.text.slice(0, 1200)}"`,
                  contextHint: `Aluno lendo a apostila ${apostilaTitle}. Escopo: estudos. Exercício do trecho lido.`,
                },
              }));
              setActiveSelection(null);
            }}
          >
            Exercício deste trecho
          </Button>
          <Button size="sm" variant="outline" onClick={() => setActiveSelection(null)}>
            Fechar
          </Button>
        </div>
      )}

      {/* Notes drawer */}
      {noteOpen && (
        <aside className="fixed right-0 top-0 z-30 flex h-[100dvh] w-full max-w-[360px] flex-col border-l border-border bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-semibold">Suas anotações</span>
            <button aria-label="Fechar" title="Fechar" onClick={() => setNoteOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 p-4">
            <Textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Escreva aqui suas anotações sobre esta lição..."
              className="h-full min-h-[300px] resize-none"
            />
          </div>
          <div className="border-t px-4 py-3">
            <Button className="w-full" onClick={saveNote} disabled={noteSaving}>
              {noteSaving ? "Salvando..." : "Salvar anotação"}
            </Button>
          </div>
        </aside>
      )}

      {/* Marks drawer */}
      {marksOpen && (
        <aside className="fixed right-0 top-0 z-30 flex h-[100dvh] w-full max-w-[360px] flex-col border-l border-border bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-semibold">Marcadores e Seções</span>
            <button aria-label="Fechar" title="Fechar" onClick={() => setMarksOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-4">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Seções da Lição</h4>
                <div className="space-y-2">
                  {/* Seções dinâmicas baseadas no markdown poderiam vir aqui */}
                  <p className="text-xs text-muted-foreground italic px-2">Navegue rapidamente entre as seções desta lição.</p>
                  <Button variant="ghost" className="w-full justify-start text-sm py-2 h-auto" onClick={() => contentRef.current?.scrollTo({top: 0, behavior: 'smooth'})}>
                    Início da lição
                  </Button>
                </div>
              </div>
              
              <Separator />

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Itens Marcados</h4>
                <div className="space-y-2">
                  {flat.filter(l => l.bookmarked).map(l => (
                    <button
                      key={l.id}
                      onClick={() => {
                        goToLesson(l.id);
                        setMarksOpen(false);
                      }}
                      className={cn(
                        "flex w-full flex-col gap-0.5 rounded-lg border border-border/60 p-3 text-left hover:bg-accent transition-colors",
                        selectedLessonId === l.id && "border-primary/40 bg-primary/5"
                      )}
                    >
                      <div className="text-[10px] text-muted-foreground uppercase tracking-tight">
                        {l.moduleTitle} · {l.chapterTitle}
                      </div>
                      <div className="text-sm font-medium line-clamp-1">{l.title}</div>
                    </button>
                  ))}
                  {flat.filter(l => l.bookmarked).length === 0 && (
                    <div className="text-center py-6 border-2 border-dashed border-border/40 rounded-xl">
                      <Bookmark className="h-6 w-6 text-muted-foreground/30 mx-auto mb-2" />
                      <p className="text-xs text-muted-foreground">Nenhuma lição favoritada ainda.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ScrollArea>
        </aside>
      )}
    </div>
  );
}

function updateLessonInTree(
  t: Tree | null,
  lessonId: string,
  fn: (l: Lesson) => Lesson,
): Tree | null {
  if (!t) return t;
  return {
    ...t,
    modules: t.modules.map((m) => ({
      ...m,
      chapters: m.chapters.map((c) => ({
        ...c,
        lessons: c.lessons.map((l) => (l.id === lessonId ? fn(l) : l)),
      })),
    })),
  };
}

function SidebarInner({
  apostilaTitle,
  tree,
  selectedLessonId,
  onSelect,
  progressPct,
  completedLessons,
  totalLessons,
  onBack,
}: {
  apostilaTitle: string;
  tree: Tree;
  selectedLessonId: string | null;
  onSelect: (id: string) => void;
  progressPct: number;
  completedLessons: number;
  totalLessons: number;
  onBack: () => void;
}) {
  return (
    <>
      <div className="border-b border-border/60 px-4 py-4">
        <button
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Voltar
        </button>
        <div className="font-display text-base font-semibold leading-tight">
          {apostilaTitle}
        </div>
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
            <span>Progresso das partes</span>
            <span>
              {completedLessons} de {totalLessons} {totalLessons === 1 ? 'parte' : 'partes'} · {progressPct}%
            </span>
          </div>
          <Progress value={progressPct} className="h-1.5" />
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="px-2 py-3">
          {(() => {
            const partNumberById = new Map<string, number>();
            let n = 0;
            for (const m of tree.modules)
              for (const c of m.chapters)
                for (const l of c.lessons) partNumberById.set(l.id, ++n);
            return tree.modules.map((m) => (
              <ModuleBlock
                key={m.id}
                module={m}
                selectedLessonId={selectedLessonId}
                onSelect={onSelect}
                partNumberById={partNumberById}
              />
            ));
          })()}
        </div>
      </ScrollArea>
    </>
  );
}

function ModuleBlock({
  module: mod,
  selectedLessonId,
  onSelect,
  partNumberById,
}: {
  module: ModuleT;
  selectedLessonId: string | null;
  onSelect: (id: string) => void;
  partNumberById: Map<string, number>;
}) {
  const [open, setOpen] = useState(true);
  const containsSelected = mod.chapters.some((c) => c.lessons.some((l) => l.id === selectedLessonId));
  return (
    <div className="mb-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn("flex w-full items-center gap-1 px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider hover:text-foreground", containsSelected ? "text-primary" : "text-muted-foreground")}
      >
        <ChevronRight
          className={cn("h-3 w-3 transition-transform", open && "rotate-90")}
        />
        <span className="line-clamp-1" title={mod.title}>{mod.title}</span>
      </button>
      {open && (
        <div className="ml-2 border-l border-border/50 pl-2">
          {mod.chapters.map((c) => (
            <ChapterBlock
              key={c.id}
              chapter={c}
              selectedLessonId={selectedLessonId}
              onSelect={onSelect}
              partNumberById={partNumberById}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ChapterBlock({
  chapter,
  selectedLessonId,
  onSelect,
  partNumberById,
}: {
  chapter: Chapter;
  selectedLessonId: string | null;
  onSelect: (id: string) => void;
  partNumberById: Map<string, number>;
}) {
  const containsSelected = chapter.lessons.some((l) => l.id === selectedLessonId);
  const [open, setOpen] = useState(containsSelected);
  useEffect(() => {
    if (containsSelected) setOpen(true);
  }, [containsSelected]);
  return (
    <div className="my-1">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn("flex w-full items-center gap-1 px-1.5 py-1 text-left text-[13px] font-medium hover:text-foreground", containsSelected ? "text-primary" : "text-foreground/85")}
      >
        <ChevronRight className={cn("h-3 w-3 transition-transform", open && "rotate-90")} />
        <span className="line-clamp-1" title={chapter.title}>{chapter.title}</span>
      </button>
      {open && (
        <div className="ml-4 border-l border-border/40 pl-2">
          {chapter.lessons.map((l) => (
            <button
              key={l.id}
              onClick={() => onSelect(l.id)}
              aria-current={selectedLessonId === l.id ? "true" : undefined}
              className={cn(
                "flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-[13px] leading-snug hover:bg-accent",
                selectedLessonId === l.id && "bg-primary/10 text-primary font-semibold shadow-[inset_2px_0_0_hsl(var(--primary))]",
              )}
            >
              {l.progress_status === "completed" ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : l.progress_status === "in_progress" ? (
                <CircleDot className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Parte {partNumberById.get(l.id)}
                </span>
                <span className="line-clamp-2" title={l.title}>{l.title}</span>
              </span>
              {l.bookmarked && (
                <BookmarkCheck className="h-3 w-3 shrink-0 text-primary" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
