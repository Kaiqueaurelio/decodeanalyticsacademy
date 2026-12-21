import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Search, Video, Upload, Loader2, ListVideo } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { Tables } from '@/integrations/supabase/types';
import { isAudioFile, youtubeImmersiveEmbedUrl, youtubeThumbnailUrl } from '@/lib/video-lessons';

type Material = Tables<'materials'>;
type Category = Tables<'categories'>;

export default function VideoLessonsPage() {
  const navigate = useNavigate();
  const [lessons, setLessons] = useState<Material[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(false);
      try {
      const [lessonsRes, categoriesRes] = await Promise.all([
        supabase.from('materials').select('*').eq('type', 'video').order('created_at', { ascending: true }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      ]);
      if (cancelled) return;
      // Falha de consulta não é "nenhuma aula": mostra erro com nova tentativa.
      if (lessonsRes.error || categoriesRes.error) { setLoadError(true); setLoading(false); return; }
      setLessons((lessonsRes.data || []).filter((l) => (l.file_path || youtubeImmersiveEmbedUrl(l.file_url)) && !isAudioFile(l.file_path) && !isAudioFile(l.title)));
      setCategories(categoriesRes.data || []);
      setLoading(false);
      } catch {
        if (!cancelled) { setLoadError(true); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? map.get(id) || null : null);
  }, [categories]);

  const usedCategories = useMemo(() => {
    const ids = new Set(lessons.map((l) => l.category_id).filter(Boolean));
    return categories.filter((c) => ids.has(c.id));
  }, [lessons, categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lessons.filter((l) => {
      if (categoryId !== 'all' && l.category_id !== categoryId) return false;
      if (!q) return true;
      const cat = categoryName(l.category_id) || '';
      return `${l.title} ${l.description || ''} ${cat}`.toLowerCase().includes(q);
    });
  }, [lessons, search, categoryId, categoryName]);

  // Playlist = categoria do material; a ordem das aulas é a ordem de envio.
  const playlists = useMemo(() => {
    const groups = new Map<string, { id: string; name: string; lessons: Material[] }>();
    for (const lesson of filtered) {
      const key = lesson.category_id || 'avulsas';
      if (!groups.has(key)) {
        groups.set(key, { id: key, name: categoryName(lesson.category_id) || 'Aulas avulsas', lessons: [] });
      }
      groups.get(key)!.lessons.push(lesson);
    }
    return [...groups.values()];
  }, [filtered, categoryName]);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="mb-5">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
          <Video className="h-3.5 w-3.5" /> Aulas em vídeo
        </div>
        <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
          Assista às aulas quando quiser
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          Aulas em vídeo da plataforma, organizadas em playlists, para assistir sem sair daqui. Selecione uma aula para assistir.
        </p>
      </header>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar aula, playlist ou assunto..."
            className="pl-9"
            aria-label="Buscar aulas em vídeo"
          />
        </div>
        {usedCategories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant={categoryId === 'all' ? 'default' : 'outline'} onClick={() => setCategoryId('all')}>
              Todas
            </Button>
            {usedCategories.map((c) => (
              <Button
                key={c.id}
                size="sm"
                variant={categoryId === c.id ? 'default' : 'outline'}
                onClick={() => setCategoryId(c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando aulas...
        </div>
      ) : loadError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Video className="h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium text-foreground">Não foi possível carregar as aulas</p>
            <p className="max-w-md text-sm text-muted-foreground">Isso não quer dizer que não haja aulas — pode ser só a conexão.</p>
            <Button variant="outline" className="mt-3" onClick={() => setReloadKey((k) => k + 1)}>Tentar novamente</Button>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Video className="h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium text-foreground">
              {lessons.length === 0 ? 'Nenhuma aula em vídeo ainda' : 'Nenhuma aula encontrada'}
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {lessons.length === 0
                ? 'As aulas aparecem aqui assim que forem publicadas.'
                : 'Tente outra busca ou limpe o filtro de playlist.'}
            </p>
            {lessons.length > 0 && (search.trim() || categoryId !== 'all') && (
              <Button variant="outline" className="mt-3" onClick={() => { setSearch(''); setCategoryId('all'); }}>Limpar busca e filtro</Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {playlists.map((playlist) => (
            <section key={playlist.id} aria-label={`Playlist ${playlist.name}`}>
              <div className="mb-3 flex items-center gap-2">
                <ListVideo className="h-5 w-5 text-primary" />
                <h2 className="font-display text-lg font-bold text-foreground">{playlist.name}</h2>
                <Badge variant="secondary" className="text-[10px]">
                  {playlist.lessons.length} {playlist.lessons.length === 1 ? 'aula' : 'aulas'}
                </Badge>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
          {playlist.lessons.map((lesson, index) => {
            const cat = categoryName(lesson.category_id);
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => navigate(`/video/${lesson.id}`)}
                className="group overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-muted">
                    {youtubeThumbnailUrl(lesson.file_url) ? (
                      <img
                        src={youtubeThumbnailUrl(lesson.file_url) as string}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/25 to-primary/5">
                        <Video className="h-12 w-12 text-primary/60" />
                      </div>
                    )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/35">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm transition group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 text-white" />
                    </span>
                  </div>
                  <Badge variant="secondary" className="absolute left-2 top-2 gap-1 text-[10px]">
                    <Upload className="h-3 w-3" />
                    Aula {index + 1}
                  </Badge>
                </div>
                <div className="space-y-1 p-4">
                  {cat && <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">{cat}</p>}
                  <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{(() => { try { return decodeURIComponent(lesson.title); } catch { return lesson.title; } })()}</h2>
                  {lesson.description && (
                    <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">{lesson.description}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(lesson.created_at).toLocaleDateString('pt-BR')}
                  </p>
                </div>
              </button>
            );
          })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
