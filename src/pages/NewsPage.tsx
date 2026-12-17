import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Newspaper, WifiOff } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { InAppNewsReader } from '@/components/news/InAppNewsReader';
import { decodeHtmlEntities } from '@/lib/content-formatting';

interface NewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  image: string | null;
  source: string;
  publishedAt: string;
  category: string;
}

interface NewsResponse {
  items: NewsItem[];
  errors: string[];
  fetchedAt: string;
}

const CACHE_KEY = 'decode_tech_news_cache_v2';
const REFRESH_MS = 15 * 60 * 1000;

const FILTERS = [
  'Todos',
  'Inteligência Artificial',
  'Computadores',
  'Windows',
  'Linux',
  'Hardware',
  'Segurança',
  'Programação',
  'Smartphones',
  'Apple',
  'Android',
];

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `há ${d}d`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

function loadCache(): NewsResponse | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as NewsResponse) : null;
  } catch {
    return null;
  }
}

function saveCache(data: NewsResponse) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* quota */
  }
}

export default function NewsPage() {
  const cached = useMemo(() => loadCache(), []);
  const [items, setItems] = useState<NewsItem[]>(cached?.items ?? []);
  const [errors, setErrors] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(cached?.fetchedAt ?? null);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>('Todos');
  const [visibleCount, setVisibleCount] = useState(18);
  const [viewer, setViewer] = useState<NewsItem | null>(null);
  const [pullY, setPullY] = useState(0);
  const startY = useRef<number | null>(null);
  const dragging = useRef(false);

  const fetchNews = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const { data, error } = await supabase.functions.invoke<NewsResponse>('tech-news');
      if (error) throw error;
      if (!data || !Array.isArray(data.items)) throw new Error('invalid-response');
      setErrors(data.errors || []);
      // Resposta vazia não apaga notícias já exibidas nem envenena o cache:
      // feed quebrado é falha, não "sem notícias".
      if (data.items.length > 0) {
        setItems(data.items);
        setFetchedAt(data.fetchedAt);
        saveCache(data);
      }
      setLoadFailed(data.items.length === 0 && (data.errors?.length ?? 0) > 0);
    } catch {
      setLoadFailed(true);
      setErrors((e) => (e.length ? e : ['network']));
    } finally {
      setHasLoaded(true);
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNews(!!cached);
    const t = setInterval(() => fetchNews(true), REFRESH_MS);
    return () => clearInterval(t);
  }, [fetchNews, cached]);

  // Pull-to-refresh (mobile)
  useEffect(() => {
    if (typeof window === 'undefined' || !('ontouchstart' in window)) return;
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || viewer) return;
      startY.current = e.touches[0].clientY;
      dragging.current = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!dragging.current || startY.current == null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) return setPullY(0);
      setPullY(Math.min(90, dy * 0.5));
    };
    const onEnd = () => {
      if (!dragging.current) return;
      dragging.current = false;
      startY.current = null;
      if (pullY >= 60 && !refreshing) fetchNews();
      setPullY(0);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [pullY, refreshing, viewer, fetchNews]);

  const filtered = useMemo(() => {
    const seen = new Set<string>();
    const unique = items.filter((i) => {
      const key = (i.link || decodeHtmlEntities(i.title)).trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return filter === 'Todos' ? unique : unique.filter((i) => i.category === filter);
  }, [items, filter]);

  const openViewer = (item: NewsItem) => {
    setViewer(item);
  };


  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Pull indicator */}
      {pullY > 0 && (
        <div
          aria-hidden
          className="fixed top-0 left-0 right-0 z-50 flex justify-center pointer-events-none"
          style={{ transform: `translateY(${pullY - 30}px)` }}
        >
          <div className="mt-2 h-9 w-9 rounded-full bg-card border border-border shadow-lg flex items-center justify-center">
            <RefreshCw className="h-4 w-4 text-primary" style={{ transform: `rotate(${pullY * 4}deg)` }} />
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur bg-background/80 border-b border-border">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 -ml-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Newspaper className="h-5 w-5 text-primary shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold truncate">Notícias de Tecnologia</h1>
              {fetchedAt && (
                <p className="text-[11px] text-muted-foreground truncate">
                  Atualizado {timeAgo(fetchedAt)} · {items.length} notícias
                </p>
              )}
            </div>
          </div>
          <button
            onClick={() => fetchNews()}
            disabled={refreshing}
            className="p-2 rounded-lg hover:bg-muted transition-colors disabled:opacity-50"
            aria-label="Atualizar"
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </button>
        </div>

        {/* Filters */}
        <div className="max-w-5xl mx-auto px-4 pb-3 -mt-1">
          <div className="flex flex-wrap gap-2 scrollbar-none">
            {FILTERS.map((f) => {
              const active = f === filter;
              return (
                <button
                  key={f}
                  onClick={() => { setFilter(f); setVisibleCount(18); }}
                  className={cn(
                    'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all border',
                    active
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/30'
                      : 'bg-card hover:bg-muted border-border text-foreground/80',
                  )}
                >
                  {f}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5">
        {/* Falha ao atualizar com cache na tela: avisa sem esconder o conteúdo. */}
        {loadFailed && items.length > 0 && (
          <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <p className="min-w-0 flex-1">Não foi possível atualizar agora. Você está vendo as últimas notícias carregadas.</p>
            <button
              type="button"
              onClick={() => void fetchNews()}
              disabled={refreshing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:border-primary/50 disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
              Tentar novamente
            </button>
          </div>
        )}


        {loading && items.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl bg-card border border-border overflow-hidden animate-pulse">
                <div className="h-40 bg-muted" />
                <div className="p-4 space-y-2">
                  <div className="h-3 bg-muted rounded w-1/3" />
                  <div className="h-4 bg-muted rounded w-full" />
                  <div className="h-4 bg-muted rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground text-sm">
            {items.length === 0 ? (
              <div className="flex flex-col items-center gap-3">
                {loadFailed ? (
                  <>
                    <WifiOff className="h-8 w-8" aria-hidden="true" />
                    <p className="max-w-sm">
                      Não foi possível carregar as notícias agora
                      {errors.length > 0 ? ' (as fontes não responderam)' : ''}.
                      Isso não quer dizer que não haja notícias — tente de novo em instantes.
                    </p>
                  </>
                ) : (
                  <>
                    <Newspaper className="h-8 w-8" aria-hidden="true" />
                    <p className="max-w-sm">
                      {hasLoaded
                        ? 'Nenhuma notícia disponível no momento. Novas notícias entram automaticamente; você também pode tentar atualizar agora.'
                        : 'Carregando notícias…'}
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void fetchNews()}
                  disabled={refreshing}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden="true" />
                  {refreshing ? 'Tentando…' : 'Tentar novamente'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <p>Nenhuma notícia nesta categoria no momento.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => { setFilter('Todos'); setVisibleCount(18); }}
                    className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary/50"
                  >
                    Ver todas as categorias
                  </button>
                  <button
                    type="button"
                    onClick={() => void fetchNews()}
                    disabled={refreshing}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary/50 disabled:opacity-50"
                  >
                    <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden="true" />
                    {refreshing ? 'Tentando…' : 'Tentar novamente'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.slice(0, visibleCount).map((item) => (
              <NewsCard key={item.id} item={item} onOpen={() => openViewer(item)} />
            ))}
          </div>
        )}

        {filtered.length > visibleCount && (
          <div className="mt-8 text-center">
            <button type="button" onClick={() => setVisibleCount((count) => count + 18)} className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium hover:border-primary/50">
              Mostrar mais notícias ({filtered.length - visibleCount} restantes)
            </button>
          </div>
        )}

        <p className="text-center text-[11px] text-muted-foreground/60 mt-10">
          Atualização automática a cada 15 minutos. Puxe para baixo para atualizar.
        </p>
      </main>

      {/* Leitor in-app — nunca sai da plataforma */}
      {viewer && <InAppNewsReader item={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}


function NewsCard({ item, onOpen }: { item: NewsItem; onOpen: () => void }) {
  const [imgOk, setImgOk] = useState(!!item.image);
  return (
    <button
      onClick={onOpen}
      className="group text-left rounded-2xl overflow-hidden bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/10 transition-all flex flex-col"
    >
      <div className="relative aspect-[16/9] bg-muted overflow-hidden">
        {imgOk && item.image ? (
          <img
            src={item.image}
            alt=""
            loading="lazy"
            onError={() => setImgOk(false)}
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/20 to-purple-500/20">
            <Newspaper className="h-10 w-10 text-primary/60" />
          </div>
        )}
        <span className="absolute top-2 left-2 rounded-full bg-black/70 backdrop-blur text-white text-[10px] font-semibold px-2 py-1">
          {decodeHtmlEntities(item.source)}
        </span>
        {item.category && item.category !== 'Geral' && (
          <span className="absolute top-2 right-2 rounded-full bg-primary/90 text-primary-foreground text-[10px] font-semibold px-2 py-1">
            {decodeHtmlEntities(item.category)}
          </span>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col gap-2">
        <h3 className="font-bold text-sm leading-snug line-clamp-3 group-hover:text-primary transition-colors">
          {decodeHtmlEntities(item.title)}
        </h3>
        {item.summary && (
          <p className="text-xs text-muted-foreground line-clamp-2">{decodeHtmlEntities(item.summary)}</p>
        )}
        <p className="text-[11px] text-muted-foreground/70 mt-auto pt-1">{timeAgo(item.publishedAt)}</p>
      </div>
    </button>
  );
}

