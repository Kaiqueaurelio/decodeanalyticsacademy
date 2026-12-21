import { useEffect, useMemo, useState } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ArrowLeft, FileText, Image as ImageIcon, Video, Music, FileSpreadsheet,
  Presentation, FileType, Link2, Library, Search, ExternalLink, Download,
  Eye, Share2, Copy, Star,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ActionSheet, type ActionItem } from '@/components/ActionSheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { markdownToHtml } from '@/lib/markdown-html';
import { Loader2, X } from 'lucide-react';
import { SwipeableRow, type SwipeAction } from '@/components/SwipeableRow';
import { useLongPress } from '@/hooks/useLongPress';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMaterialFavorites } from '@/hooks/useMaterialFavorites';
import { toast } from 'sonner';
import type { Tables } from '@/integrations/supabase/types';


/** Limpa título de arquivo só na exibição (sem alterar o dado salvo). */
function cleanDisplayTitle(raw: string | null | undefined): string {
  if (!raw) return 'Material de estudo';
  let t = raw;
  try { t = decodeURIComponent(t); } catch { /* mantém original */ }
  t = t
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ' ')
    .replace(/%20/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || 'Material de estudo';
}

type Material = Tables<'materials'>;

/** Material de texto (.md/.markdown) abre formatado no app, não cru em outra aba. */
export function isMarkdownMaterial(m: { title?: string | null; file_path?: string | null; file_url?: string | null; type?: string | null }): boolean {
  const candidates = [m.file_path, m.file_url, m.title].filter(Boolean) as string[];
  return candidates.some((value) => /\.(md|markdown)(\?|#|$)/i.test(value.trim()));
}
type Category = Tables<'categories'>;

const TYPE_META: Record<string, { label: string; icon: LucideIcon; hue: string }> = {
  pdf: { label: 'PDF', icon: FileText, hue: '0 84% 60%' },
  video: { label: 'Vídeo', icon: Video, hue: '270 91% 65%' },
  audio: { label: 'Áudio', icon: Music, hue: '142 76% 55%' },
  image: { label: 'Imagem', icon: ImageIcon, hue: '189 100% 50%' },
  gif: { label: 'GIF', icon: ImageIcon, hue: '189 100% 50%' },
  powerpoint: { label: 'Slides', icon: Presentation, hue: '24 95% 60%' },
  word: { label: 'Word', icon: FileType, hue: '210 100% 60%' },
  excel: { label: 'Excel', icon: FileSpreadsheet, hue: '142 76% 45%' },
  link: { label: 'Link', icon: Link2, hue: '189 100% 50%' },
  exam: { label: 'Prova', icon: FileText, hue: '0 84% 60%' },
  other: { label: 'Outro', icon: FileText, hue: '210 10% 60%' },
};

// Cada tipo conhecido entra em exatamente um grupo (Word e Outro inclusos),
// para a soma das contagens bater com o total. Tipos desconhecidos caem em
// "Outros" em vez de sumirem dos filtros.
const TYPE_GROUPS: { key: string; label: string; types: string[] }[] = [
  { key: 'all', label: 'Todos', types: [] },
  { key: 'doc', label: 'PDFs', types: ['pdf', 'exam'] },
  { key: 'word', label: 'Word', types: ['word'] },
  { key: 'slide', label: 'Slides', types: ['powerpoint'] },
  { key: 'video', label: 'Vídeos', types: ['video'] },
  { key: 'audio', label: 'Áudios', types: ['audio'] },
  { key: 'image', label: 'Imagens', types: ['image', 'gif'] },
  { key: 'sheet', label: 'Planilhas', types: ['excel'] },
  { key: 'link', label: 'Links', types: ['link'] },
  { key: 'other', label: 'Outros', types: ['other'] },
];

const KNOWN_TYPES = new Set(TYPE_GROUPS.flatMap((g) => g.types));

function normalizedType(m: Material): string {
  return String(m.type ?? 'other').toLowerCase();
}

function matchesTypeGroup(m: Material, group: (typeof TYPE_GROUPS)[number]): boolean {
  const type = normalizedType(m);
  if (group.key === 'all') return true;
  if (group.key === 'other') return type === 'other' || !KNOWN_TYPES.has(type);
  return group.types.includes(type);
}

export default function BibliotecaPage() {
  const navigate = useNavigate();
  const { isFavorite, toggle: toggleFavorite } = useMaterialFavorites();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState(24);
  const [markdownMaterial, setMarkdownMaterial] = useState<Material | null>(null);
  const [markdownHtml, setMarkdownHtml] = useState('');
  const [markdownState, setMarkdownState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [markdownRawUrl, setMarkdownRawUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setLoadError(false);
      try {
      const [{ data: mats, error: matsError }, { data: cats, error: catsError }] = await Promise.all([
        supabase.from('materials').select('*').order('created_at', { ascending: false }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      ]);
      if (!active) return;
      // Falha de consulta não é "nenhum material": mostra erro com nova tentativa.
      if (matsError || catsError) { setLoadError(true); setLoading(false); return; }
      // Bucket privado: material pode ter só file_path. Resolver a URL
      // assinada já no carregamento faz o "Abrir" (Outro/Word inclusos)
      // funcionar no clique, sem depender de window.open após await.
      const resolved = await Promise.all((mats ?? []).map(async (m) => {
        if (m.file_path && normalizedType(m) !== 'link') {
          const { data } = await supabase.storage
            .from('materials')
            .createSignedUrl(m.file_path, 3600);
          if (data?.signedUrl) return { ...m, file_url: data.signedUrl };
        }
        return m;
      }));
      if (!active) return;
      setMaterials(resolved);
      setCategories(cats ?? []);
      setLoading(false);
      } catch {
        if (active) { setLoadError(true); setLoading(false); }
      }
    })();
    return () => { active = false; };
  }, [reloadKey]);

  // Base deduplicada única: lista, total do cabeçalho e contagens dos
  // filtros saem da mesma fonte, então os números sempre conferem.
  const deduped = useMemo(() => {
    const seen = new Set<string>();
    return materials.filter((m) => {
      const dedupeKey = `${cleanDisplayTitle(m.title).toLowerCase()}|${m.file_path ?? m.file_url ?? ''}`;
      if (seen.has(dedupeKey)) return false;
      seen.add(dedupeKey);
      return true;
    });
  }, [materials]);

  const filtered = useMemo(() => {
    const group = TYPE_GROUPS.find(g => g.key === typeFilter) ?? TYPE_GROUPS[0];
    return deduped.filter(m => {
      if (!matchesTypeGroup(m, group)) return false;
      if (categoryFilter !== 'all' && m.category_id !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const inTitle = m.title?.toLowerCase().includes(q);
        const inDesc = m.description?.toLowerCase().includes(q);
        if (!inTitle && !inDesc) return false;
      }
      return true;
    });
  }, [deduped, typeFilter, categoryFilter, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    TYPE_GROUPS.forEach(g => {
      c[g.key] = deduped.filter(m => matchesTypeGroup(m, g)).length;
    });
    return c;
  }, [deduped]);

  const handleOpen = async (m: Material) => {
    if (normalizedType(m) === 'video') {
      navigate(`/video/${m.id}`);
      return;
    }
    if (isMarkdownMaterial(m)) {
      // .md cru no navegador é ilegível: busca o texto e renderiza formatado.
      setMarkdownMaterial(m);
      setMarkdownHtml('');
      setMarkdownState('loading');
      setMarkdownRawUrl(null);
      try {
        let url = m.file_url;
        if (m.file_path) {
          const { data } = await supabase.storage
            .from('materials')
            .createSignedUrl(m.file_path, 3600);
          if (data?.signedUrl) url = data.signedUrl;
        }
        if (!url) throw new Error('sem-url');
        setMarkdownRawUrl(url);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`http-${response.status}`);
        const text = await response.text();
        setMarkdownHtml(markdownToHtml(text));
        setMarkdownState('ready');
      } catch {
        setMarkdownState('error');
      }
      return;
    }
    // Materiais do bucket privado podem ter só file_path (sem file_url):
    // sem gerar a URL assinada, o "Abrir" não fazia nada — era o caso dos
    // itens de tipo Outro/Word enviados pelo admin.
    let url = m.file_url;
    if (m.file_path) {
      const { data } = await supabase.storage
        .from('materials')
        .createSignedUrl(m.file_path, 3600);
      if (data?.signedUrl) url = data.signedUrl;
    }
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Este material ainda não tem arquivo ou link disponível.');
    }
  };

  const categoryName = (id: string | null) =>
    categories.find(c => c.id === id)?.name ?? 'Geral';

  return (
    <div className="min-h-dvh bg-background selection:bg-primary/20">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-content-show">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')} aria-label="Voltar">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Library className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold leading-tight">Biblioteca</h1>
              <p className="text-xs text-muted-foreground">
                {loading ? 'Carregando…' : `${deduped.length} materiais disponíveis`}
              </p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisibleCount(24); }}
            placeholder="Buscar por título ou descrição…"
            className="pl-9"
          />
        </div>

        {/* Type chips */}
        <div className="flex flex-wrap gap-2 pb-2 mb-3 scrollbar-hide">
          {TYPE_GROUPS.map(g => {
            const active = typeFilter === g.key;
            const n = counts[g.key] ?? 0;
            return (
              <button
                key={g.key}
                onClick={() => { setTypeFilter(g.key); setVisibleCount(24); }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                    : 'bg-card border-border/60 text-muted-foreground hover:text-foreground hover:border-border'
                }`}
              >
                {g.label}{!loading && <span className="opacity-70 ml-1">({n})</span>}
              </button>
            );
          })}
        </div>

        {/* Category chips */}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-3 mb-5 scrollbar-hide">
            <button
              onClick={() => { setCategoryFilter('all'); setVisibleCount(24); }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all ${
                categoryFilter === 'all'
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-card border-border/60 text-muted-foreground hover:text-foreground'
              }`}
            >
              Todas as disciplinas
            </button>
            {categories.map(c => (
              <button
                key={c.id}
                onClick={() => { setCategoryFilter(c.id); setVisibleCount(24); }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all ${
                  categoryFilter === c.id
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-card border-border/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-40 rounded-2xl shimmer bg-card/50" />
            ))}
          </div>
        ) : loadError ? (
          <Card className="p-12 text-center border-dashed bg-card/30 backdrop-blur-sm rounded-3xl">
            <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Library className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <p className="text-base font-semibold">Não foi possível carregar a biblioteca</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">Isso não quer dizer que não haja materiais — pode ser só a conexão.</p>
            <Button variant="outline" className="mt-5" onClick={() => setReloadKey((k) => k + 1)}>Tentar novamente</Button>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="p-12 text-center border-dashed bg-card/30 backdrop-blur-sm rounded-3xl">
            <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Library className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <p className="text-base font-semibold">Nenhum material encontrado</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">Não encontramos nada com esses filtros. Tente buscar por outros termos.</p>
            {(search.trim() || typeFilter !== 'all' || categoryFilter !== 'all') && (
              <Button variant="outline" className="mt-5" onClick={() => { setSearch(''); setTypeFilter('all'); setCategoryFilter('all'); }}>Limpar busca e filtros</Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 stagger-children">
            {filtered.slice(0, visibleCount).map((m, idx) => (
              <MaterialCard
                key={m.id}
                material={m}
                idx={idx}
                categoryName={categoryName(m.category_id)}
                onOpen={() => handleOpen(m)}
                isFavorite={isFavorite(m.id)}
                onToggleFavorite={async () => {
                  const nowFav = await toggleFavorite(m.id);
                  toast.success(nowFav ? '⭐ Adicionado aos favoritos' : 'Removido dos favoritos');
                }}
              />
            ))}
          </div>
        )}
        {!loading && filtered.length > visibleCount && (
          <div className="mt-8 text-center">
            <Button variant="outline" onClick={() => setVisibleCount((count) => count + 24)}>
              Mostrar mais materiais ({filtered.length - visibleCount} restantes)
            </Button>
          </div>
        )}
      </main>

      <Dialog open={!!markdownMaterial} onOpenChange={(open) => { if (!open) setMarkdownMaterial(null); }}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-3xl overflow-hidden p-0">
          <DialogHeader className="border-b border-border px-5 py-4 pr-12 text-left">
            <DialogTitle className="text-base leading-snug">
              {markdownMaterial ? cleanDisplayTitle(markdownMaterial.title) : 'Material'}
            </DialogTitle>
            <p className="text-xs text-muted-foreground">Texto formatado dentro do app</p>
          </DialogHeader>
          <div className="max-h-[calc(92dvh-96px)] overflow-y-auto px-5 py-5">
            {markdownState === 'loading' && (
              <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Abrindo material formatado…
              </div>
            )}
            {markdownState === 'error' && (
              <div className="space-y-4 py-6 text-center">
                <p className="text-sm text-muted-foreground">
                  Não foi possível carregar o texto formatado agora.
                </p>
                {markdownRawUrl && (
                  <Button type="button" variant="outline" onClick={() => window.open(markdownRawUrl, '_blank', 'noopener,noreferrer')}>
                    Abrir arquivo original
                  </Button>
                )}
              </div>
            )}
            {markdownState === 'ready' && (
              <div
                className="apostila-prose text-[15px] leading-relaxed text-foreground [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_table]:my-4 [&_table]:w-full [&_th]:border [&_th]:border-border [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_img]:max-w-full [&_img]:rounded-lg"
                dangerouslySetInnerHTML={{ __html: markdownHtml }}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">
            {markdownRawUrl ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => window.open(markdownRawUrl, '_blank', 'noopener,noreferrer')}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Arquivo original
              </Button>
            ) : <span />}
            <Button type="button" size="sm" onClick={() => setMarkdownMaterial(null)}>
              <X className="mr-1.5 h-3.5 w-3.5" /> Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Card individual com long-press → bottom sheet de ações
// ─────────────────────────────────────────────────────────
function MaterialCard({
  material: m,
  idx,
  categoryName,
  onOpen,
  isFavorite,
  onToggleFavorite,
}: {
  material: Material;
  idx: number;
  categoryName: string;
  onOpen: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void | Promise<void>;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const isMobile = useIsMobile();
  const baseMeta = TYPE_META[normalizedType(m)] ?? TYPE_META.other;
  const meta = isMarkdownMaterial(m) ? { ...baseMeta, label: 'Texto formatado' } : baseMeta;
  const Icon = meta.icon;
  const longPress = useLongPress(() => setSheetOpen(true));

  const shareMaterial = async () => {
    const url = m.file_url || window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: m.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copiado');
      }
    } catch { /* cancelado */ }
  };

  const copyLink = async () => {
    if (!m.file_url) { toast.error('Sem link disponível'); return; }
    await navigator.clipboard.writeText(m.file_url);
    toast.success('Link copiado');
  };

  const actions: ActionItem[] = [
    {
      id: 'open',
      label: normalizedType(m) === 'video' ? 'Assistir' : 'Abrir',
      description: meta.label,
      icon: Eye,
      variant: 'primary',
      onSelect: onOpen,
    },
    {
      id: 'favorite',
      label: isFavorite ? 'Remover dos favoritos' : 'Favoritar',
      description: isFavorite ? 'Já está nos favoritos' : 'Marcar para acesso rápido',
      icon: Star,
      onSelect: () => { void onToggleFavorite(); },
    },
    ...(m.file_url
      ? [{
          id: 'download',
          label: 'Baixar',
          description: 'Salvar no dispositivo',
          icon: Download,
          onSelect: () => window.open(m.file_url!, '_blank', 'noopener,noreferrer'),
        } as ActionItem]
      : []),
    { id: 'share', label: 'Compartilhar', icon: Share2, onSelect: shareMaterial },
    { id: 'copy', label: 'Copiar link', icon: Copy, disabled: !m.file_url, onSelect: copyLink },
  ];

  const swipeRightActions: SwipeAction[] = [
    { id: 'open', label: normalizedType(m) === 'video' ? 'Ver' : 'Abrir', icon: Eye, variant: 'primary', onSelect: onOpen },
    { id: 'share', label: 'Enviar', icon: Share2, onSelect: shareMaterial },
    { id: 'more', label: 'Mais', icon: Copy, onSelect: () => setSheetOpen(true) },
  ];

  // Swipe → direita revela "Favoritar" em amarelo (estilo iOS Mail "Sinalizar")
  const swipeLeftActions: SwipeAction[] = [
    {
      id: 'favorite',
      label: isFavorite ? 'Desfav.' : 'Favorito',
      icon: Star,
      variant: 'warning',
      onSelect: () => { void onToggleFavorite(); },
    },
  ];

  const card = (
    <button
      onClick={(e) => {
        if (longPress.wasLongPress()) { e.preventDefault(); return; }
        onOpen();
      }}
      onTouchStart={longPress.onTouchStart}
      onTouchEnd={longPress.onTouchEnd}
      onTouchMove={longPress.onTouchMove}
      onTouchCancel={longPress.onTouchCancel}
      className="group relative text-left rounded-xl border border-border/60 bg-card p-4 hover:-translate-y-0.5 hover:border-primary/40 transition-all duration-200 animate-card-enter overflow-hidden w-full"
      style={{ animationDelay: `${Math.min(idx, 12) * 40}ms` }}
    >
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
        style={{ background: `linear-gradient(135deg, hsl(${meta.hue} / 0.10) 0%, transparent 70%)` }}
      />
      <div className="relative flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: `hsl(${meta.hue} / 0.12)`, color: `hsl(${meta.hue})` }}
        >
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 mb-1">
            <Badge variant="outline" className="text-[9px] px-1.5 py-0">{meta.label}</Badge>
            <span className="text-[10px] text-muted-foreground truncate">{categoryName}</span>
            {isFavorite && (
              <Star
                className="h-3 w-3 ml-auto shrink-0"
                style={{ color: 'hsl(45 100% 55%)', fill: 'hsl(45 100% 55%)' }}
                aria-label="Favorito"
              />
            )}
          </div>
          <p className="text-sm font-semibold leading-snug line-clamp-2">{cleanDisplayTitle(m.title)}</p>
          {m.description && (
            <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{m.description}</p>
          )}
        </div>
      </div>
      <div className="relative flex items-center justify-end gap-1 mt-3 opacity-60 group-hover:opacity-100 transition-opacity">
        <span className="text-[10px] text-primary font-medium flex items-center gap-1">
          {normalizedType(m) === 'video' ? 'Assistir' : 'Abrir'} <ExternalLink className="h-3 w-3" />
        </span>
      </div>
    </button>
  );

  return (
    <ActionSheet
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      title={cleanDisplayTitle(m.title)}
      description={`${meta.label} • ${categoryName}`}
      actions={actions}
      trigger={
        <SwipeableRow rightActions={swipeRightActions} leftActions={swipeLeftActions} disabled={!isMobile}>
          {card}
        </SwipeableRow>
      }
    />
  );
}
