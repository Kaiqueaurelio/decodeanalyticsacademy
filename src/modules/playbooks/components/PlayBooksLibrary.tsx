// PlayBooks Library — Home + grid/shelves with Continue Reading & shelves
// Mobile-first refactor: tabs scrolláveis, grid 2→6 cols, prateleiras com snap.
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { fetchAllProgress, fetchBooks, probeBookFile } from '../api';
import { pbCache } from '../storage';
import type { PBBook } from '../types';
import { validatedBookFor } from '@/lib/free-books-validated';
import { Loader2, BookOpen, Star, Download, Search as SearchIcon, Upload as UploadIcon, Headphones } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

/** Limpa título de arquivo só na exibição (sem alterar o dado salvo). */
function cleanDisplayTitle(raw: string | null | undefined): string {
  if (!raw) return 'Sem título';
  let t = raw;
  try { t = decodeURIComponent(t); } catch { /* mantém original */ }
  t = t
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ' ')
    .replace(/%20/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || 'Sem título';
}

/** Normaliza para busca/agrupamento: sem acento, sem extensão, minúsculas. */
export function normalizeBookText(raw: string | null | undefined): string {
  return cleanDisplayTitle(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Capa só é usada se for uma URL plausível; vazia/espaço/"null" cai no fallback gerado. */
export function usableCoverUrl(cover: string | null | undefined): string | null {
  const c = (cover || '').trim();
  if (!c || c === '#' || /^(null|undefined)$/i.test(c)) return null;
  if (/^(https?:|data:image\/|blob:)/i.test(c) || c.startsWith('/') || c.startsWith('./')) return c;
  return null;
}

export interface PBBookGroup {
  key: string;
  primary: PBBook;
  variants: PBBook[];
  cover: string | null;
}

/** Mesmo título+autor em PDF e EPUB vira um card só, com escolha de formato. */
export function groupBooks(books: PBBook[]): PBBookGroup[] {
  const map = new Map<string, PBBook[]>();
  for (const b of books) {
    const key = `${normalizeBookText(b.title)}|${normalizeBookText(b.author)}`;
    const arr = map.get(key);
    if (arr) arr.push(b); else map.set(key, [b]);
  }
  return [...map.entries()].map(([key, variants]) => {
    const primary = variants.find((v) => usableCoverUrl(v.cover)) || variants[0];
    const cover = variants.map((v) => usableCoverUrl(v.cover)).find(Boolean) || null;
    return { key, primary, variants, cover };
  });
}

export function bookMatchesSearch(book: PBBook, query: string): boolean {
  const q = normalizeBookText(query);
  if (!q) return true;
  const haystack = [book.title, book.author, book.description, book.format]
    .map((v) => normalizeBookText(v))
    .join(' ');
  return q.split(' ').every((term) => haystack.includes(term));
}

interface Props {
  onOpen: (book: PBBook) => void;
  onUploadClick: () => void;
}

export function PlayBooksLibrary({ onOpen, onUploadClick }: Props) {
  const { user } = useAuth();
  const [books, setBooks] = useState<PBBook[]>(() => pbCache.getBooks());
  const [progress, setProgress] = useState<Record<string, { percentage: number; page: number | null; location: string | null; updatedAt: string }>>({});
  const [loading, setLoading] = useState(books.length === 0);
  const [tab, setTab] = useState<'home' | 'library' | 'audiobooks'>('home');
  const [search, setSearch] = useState('');
  // Disponibilidade real do arquivo por livro (sondagem leve): título sem
  // arquivo legível aparece como indisponível na lista, sem prometer abrir.
  const [availability, setAvailability] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(books.map(async (b) => [b.id, await probeBookFile(b.fileUrl)] as const));
      if (!cancelled) setAvailability(Object.fromEntries(entries));
    })();
    return () => { cancelled = true; };
  }, [books]);

  useEffect(() => {
    void (async () => {
      try {
        const bs = await fetchBooks();
        setBooks(bs);
        if (user) setProgress(await fetchAllProgress(user.id));
      } finally { setLoading(false); }
    })();
  }, [user]);

  const favorites = user ? new Set(pbCache.getFavorites(user.id)) : new Set<string>();
  const recentIds = user ? pbCache.getRecent(user.id) : [];
  const downloaded = user ? new Set(pbCache.getDownloaded(user.id)) : new Set<string>();

  const continueReading = useMemo(() => {
    return books
      .filter((b) => (progress[b.id]?.percentage ?? 0) > 0 && (progress[b.id]?.percentage ?? 0) < 99)
      .sort((a, b) => (progress[b.id]?.updatedAt || '').localeCompare(progress[a.id]?.updatedAt || ''))
      .slice(0, 12);
  }, [books, progress]);

  const recently = useMemo(() => recentIds.map((id) => books.find((b) => b.id === id)).filter(Boolean) as PBBook[], [recentIds, books]);

  const searching = search.trim().length > 0;
  const filtered = useMemo(
    () => (searching ? books.filter((b) => bookMatchesSearch(b, search)) : books),
    [books, search, searching],
  );
  // Títulos sem arquivo legível (sondagem respondeu false): listados no
  // aviso para a administração reenviar — nada é inventado nem escondido.
  const unavailableTitles = useMemo(
    () => groupBooks(books)
      .filter((g) => g.variants.every((v) => availability[v.id] === false) && !validatedBookFor(normalizeBookText(g.primary.title)))
      .map((g) => g.primary.title),
    [books, availability],
  );
  const allGroups = useMemo(() => groupBooks(books), [books]);
  const filteredGroups = useMemo(() => groupBooks(filtered), [filtered]);
  const groupOf = (list: PBBook[]) => {
    const keys = new Set(list.map((b) => `${normalizeBookText(b.title)}|${normalizeBookText(b.author)}`));
    return allGroups.filter((g) => keys.has(g.key));
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Tabs — scrolláveis em mobile, com botão Enviar à direita em telas ≥sm */}
      <div className="flex items-center gap-1 border-b border-border/60 -mx-1 px-1 overflow-x-auto scrollbar-hide">
        {([
          { id: 'home', label: 'Início', icon: BookOpen },
          { id: 'library', label: 'Biblioteca', icon: Star },
          { id: 'audiobooks', label: 'Audiolivros', icon: Headphones },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-[13px] sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active ? 'text-primary border-primary' : 'text-muted-foreground border-transparent hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
        <button
          onClick={onUploadClick}
          className="ml-auto hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0"
        >
          <UploadIcon className="h-3.5 w-3.5" /> Enviar
        </button>
      </div>

      {/* Search + Upload mobile */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título ou autor…"
            className="pl-9 rounded-full text-[16px] sm:text-sm h-10"
          />
        </div>
        <button
          onClick={onUploadClick}
          className="sm:hidden h-10 w-10 rounded-full bg-primary/10 text-primary hover:bg-primary/20 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          aria-label="Enviar livro"
        >
          <UploadIcon className="h-4 w-4" />
        </button>
      </div>

      {unavailableTitles.length > 0 && (
        <div role="note" className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          <p className="font-medium">
            {unavailableTitles.length === 1
              ? '1 título está sem arquivo legível na plataforma'
              : `${unavailableTitles.length} títulos estão sem arquivo legível na plataforma`}
          </p>
          <p className="mt-1 text-muted-foreground">
            {unavailableTitles.join(' · ')}. Eles continuam no catálogo, mas não abrem
            até o arquivo ser reenviado pelo botão Enviar livro.
          </p>
        </div>
      )}

      {/* Busca vale em qualquer aba: antes ela só filtrava na aba Biblioteca
          e a Início continuava mostrando as prateleiras sem filtrar. */}
      {searching ? (
        <section aria-live="polite">
          <div className="flex items-center justify-between gap-3 mb-3 px-0.5">
            <h2 className="text-base font-semibold">
              {filteredGroups.length === 1 ? '1 livro encontrado' : `${filteredGroups.length} livros encontrados`}
            </h2>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-medium text-primary hover:underline shrink-0"
            >
              Limpar busca
            </button>
          </div>
          <BookGrid groups={filteredGroups} progress={progress} downloaded={downloaded} favorites={favorites} onOpen={onOpen} availability={availability} />
        </section>
      ) : tab === 'home' ? (
        <>
          {continueReading.length > 0 && (
            <Shelf title="Continue lendo" groups={groupOf(continueReading)} progress={progress} downloaded={downloaded} favorites={favorites} onOpen={onOpen} availability={availability} variant="continue" />
          )}
          {recently.length > 0 && (
            <Shelf title="Abertos recentemente" groups={groupOf(recently)} progress={progress} downloaded={downloaded} favorites={favorites} onOpen={onOpen} availability={availability} />
          )}
          <Shelf title="Seus livros" groups={allGroups.slice(0, 12)} progress={progress} downloaded={downloaded} favorites={favorites} onOpen={onOpen} availability={availability} />
        </>
      ) : tab === 'library' ? (
        <BookGrid groups={filteredGroups} progress={progress} downloaded={downloaded} favorites={favorites} onOpen={onOpen} availability={availability} />
      ) : tab === 'audiobooks' && (
        <Card className="p-8 sm:p-10 text-center">
          <Headphones className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm font-medium">Audiolivros em breve</p>
          <p className="text-xs text-muted-foreground mt-1">O acervo de áudio será disponibilizado nas próximas atualizações.</p>
        </Card>
      )}
    </div>
  );
}

type ProgressMap = Record<string, { percentage: number }>;

function groupProgress(group: PBBookGroup, progress: ProgressMap): number | undefined {
  const values = group.variants.map((v) => progress[v.id]?.percentage ?? 0);
  const max = Math.max(0, ...values);
  return max > 0 ? max : undefined;
}

function Shelf({ title, groups, progress, downloaded, favorites, onOpen, availability, variant }: {
  title: string;
  groups: PBBookGroup[];
  progress: ProgressMap;
  downloaded: Set<string>;
  favorites: Set<string>;
  onOpen: (b: PBBook) => void;
  availability: Record<string, boolean>;
  variant?: 'continue';
}) {
  if (groups.length === 0) return null;
  const cardWidth = variant === 'continue' ? 132 : 112;
  return (
    <section>
      <h2 className="text-base font-semibold mb-3 px-0.5">{title}</h2>
      {/* Sangra para a borda da tela em mobile (compensa px-4 do container) */}
      <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-3 -mx-4 sm:-mx-2 px-4 sm:px-2 snap-x snap-mandatory scrollbar-hide">
        {groups.map((g) => (
          <div key={g.key} className="snap-start shrink-0" style={{ width: cardWidth }}>
            <BookCard
              group={g}
              progress={groupProgress(g, progress)}
              isDownloaded={g.variants.some((v) => downloaded.has(v.id))}
              isFavorite={g.variants.some((v) => favorites.has(v.id))}
              onOpen={onOpen}
              availability={availability}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function BookGrid({ groups, progress, downloaded, favorites, onOpen, availability }: {
  groups: PBBookGroup[];
  progress: ProgressMap;
  downloaded: Set<string>;
  favorites: Set<string>;
  onOpen: (b: PBBook) => void;
  availability: Record<string, boolean>;
}) {
  if (groups.length === 0) {
    return (
      <Card className="p-8 sm:p-10 text-center">
        <BookOpen className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
        <p className="text-sm">Nenhum livro encontrado.</p>
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5 sm:gap-y-6">
      {groups.map((g) => (
        <BookCard
          key={g.key}
          group={g}
          progress={groupProgress(g, progress)}
          isDownloaded={g.variants.some((v) => downloaded.has(v.id))}
          isFavorite={g.variants.some((v) => favorites.has(v.id))}
          onOpen={onOpen}
          availability={availability}
        />
      ))}
    </div>
  );
}

function BookCard({ group, progress, isDownloaded, isFavorite, onOpen, availability }: {
  group: PBBookGroup;
  progress?: number;
  isDownloaded: boolean;
  isFavorite: boolean;
  onOpen: (b: PBBook) => void;
  availability: Record<string, boolean>;
}) {
  const book = group.primary;
  const pct = progress ? Math.round(progress) : 0;
  const [coverOk, setCoverOk] = useState(!!group.cover);
  // Se a capa do grupo mudar (ex.: chegou a variante com capa), tenta de novo.
  useEffect(() => { setCoverOk(!!group.cover); }, [group.cover]);
  const displayTitle = cleanDisplayTitle(book.title);
  const formats = [...new Map(group.variants.map((v) => [v.format, v])).values()];
  // Só declara indisponível depois da sondagem responder (undefined = checando).
  const probed = group.variants.every((v) => v.id in availability);
  const anyAvailable = group.variants.some((v) => availability[v.id]);
  const validated = validatedBookFor(normalizeBookText(book.title));
  const unavailable = probed && !anyAvailable && !validated;
  const openable = group.variants.find((v) => availability[v.id])
    || (validated ? { ...book, fileUrl: validated.url, format: 'pdf' } : book);
  return (
    <div className="group flex flex-col text-left w-full">
      <button
        type="button"
        onClick={() => { if (unavailable) return; if (!anyAvailable && validated) { window.open(validated.url, '_blank', 'noopener'); return; } onOpen(openable); }}
        disabled={unavailable}
        aria-label={unavailable ? `${displayTitle} — arquivo indisponível` : `Abrir ${displayTitle}`}
        className="relative aspect-[2/3] w-full rounded-md overflow-hidden bg-muted shadow-[0_4px_12px_-2px_rgba(0,0,0,0.18)] group-hover:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.28)] transition-all duration-300 group-hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.97]"
      >
        {group.cover && coverOk ? (
          <img
            src={group.cover}
            alt={displayTitle}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={() => setCoverOk(false)}
            onLoad={(e) => { if (e.currentTarget.naturalWidth < 2) setCoverOk(false); }}
          />
        ) : (
          <GeneratedCover title={displayTitle} author={book.author} />
        )}
        {formats.length === 1 && (
          <Badge className="absolute top-1.5 right-1.5 text-[9px] uppercase tracking-wide px-1.5 py-0 h-4 font-medium backdrop-blur-sm bg-background/80 text-foreground border-0" variant="secondary">
            {book.format}
          </Badge>
        )}
        {isDownloaded && (
          <div className="absolute top-1.5 left-1.5 h-5 w-5 rounded-full bg-emerald-500/90 flex items-center justify-center" title="Disponível offline">
            <Download className="h-3 w-3 text-white" />
          </div>
        )}
        {isFavorite && (
          <Star className="absolute bottom-2 left-2 h-3.5 w-3.5" style={{ color: '#fbbf24', fill: '#fbbf24' }} />
        )}
        {pct > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-background/40">
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
        )}
      </button>
      <div className="mt-2 px-0.5 flex flex-col gap-0.5">
        <h3 className="font-medium text-[12px] sm:text-[13px] leading-snug line-clamp-2">{displayTitle}</h3>
        {book.author && <p className="text-[10px] sm:text-[11px] text-muted-foreground line-clamp-1">{book.author}</p>}
        {pct > 0 && <p className="text-[10px] text-primary font-medium">{pct}% lido</p>}
        {unavailable && <p className="text-[10px] font-medium text-muted-foreground">Arquivo indisponível no momento</p>}
        {!anyAvailable && validated && (
          <p className="text-[10px] leading-snug text-muted-foreground">
            {validated.equivalent ? 'Edição gratuita equivalente' : 'Edição gratuita'}: {validated.realTitle} · {validated.source}
            {validated.language === 'en' ? ' · em inglês' : ''}
          </p>
        )}
        {formats.length > 1 && (
          <div className="mt-1 flex flex-wrap gap-1" aria-label="Formatos disponíveis">
            {formats.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={v.id in availability && !availability[v.id]}
                onClick={() => onOpen(v)}
                className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                Abrir {v.format}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function GeneratedCover({ title, author }: { title: string; author?: string | null }) {
  const hash = Array.from(title).reduce((a, c) => a + c.charCodeAt(0), 0);
  const solids = ['#0A0E2E', '#1E2A5A', '#2A1E5C', '#123B4F', '#3B1E4F', '#14332B'];
  const bg = solids[hash % solids.length];
  return (
    <div className="w-full h-full flex flex-col justify-between p-3 relative overflow-hidden" style={{ backgroundColor: bg }}>
      <div className="relative z-10 flex items-center gap-1.5">
        <BookOpen className="h-4 w-4 text-[#00E5FF]" />
        <span className="text-[8px] font-bold uppercase tracking-widest text-white/70">Decode Analytics</span>
      </div>
      <div className="relative z-10">
        <p className="text-white font-semibold text-[11px] leading-tight line-clamp-4 drop-shadow-sm">{title}</p>
        {author && <p className="text-white/75 text-[9px] mt-1 line-clamp-1">{author}</p>}
      </div>
    </div>
  );
}
