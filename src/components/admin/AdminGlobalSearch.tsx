import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { BookOpen, FileText, Megaphone, Search, User, X } from 'lucide-react';

type Kind = 'apostila' | 'aluno' | 'aviso' | 'material';
type Result = { id: string; title: string; kind: Kind; hint?: string };

const KIND_META: Record<Kind, { label: string; icon: typeof BookOpen }> = {
  apostila: { label: 'Apostila', icon: BookOpen },
  aluno: { label: 'Aluno', icon: User },
  aviso: { label: 'Aviso', icon: Megaphone },
  material: { label: 'Material', icon: FileText },
};

/** Busca global da Administração: apostila, aluno, aviso e material num campo só. */
export function AdminGlobalSearch({
  onOpenTab,
}: {
  onOpenTab: (tab: string, query: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); setSearched(false); return; }
    const t = setTimeout(async () => {
      const like = `%${q.replace(/[%_]/g, '')}%`;
      const [ap, alunos, avisos, mats] = await Promise.all([
        supabase.from('apostilas').select('id, title, category, published').ilike('title', like).limit(5),
        supabase.from('profiles').select('id, full_name, email').or(`full_name.ilike.${like},email.ilike.${like}`).limit(5),
        supabase.from('announcements').select('id, title, published').ilike('title', like).limit(5),
        supabase.from('materials').select('id, title').ilike('title', like).limit(5),
      ]);
      setResults([
        ...(ap.data || []).map((a) => ({ id: a.id, title: a.title, kind: 'apostila' as const, hint: a.published ? a.category : `${a.category} · oculta` })),
        ...(alunos.data || []).map((a) => ({ id: a.id, title: a.full_name || a.email, kind: 'aluno' as const, hint: a.email })),
        ...(avisos.data || []).map((a) => ({ id: a.id, title: a.title, kind: 'aviso' as const, hint: a.published ? 'Publicado' : 'Oculto' })),
        ...(mats.data || []).map((m) => ({ id: m.id, title: m.title, kind: 'material' as const })),
      ]);
      setSearched(true);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const go = (r: Result) => {
    setOpen(false);
    const tab = r.kind === 'apostila' ? 'cc-apostilas' : r.kind === 'aluno' ? 'users' : r.kind === 'aviso' ? 'announcements' : 'materials';
    onOpenTab(tab, r.kind === 'aluno' ? (r.hint || r.title) : r.title);
    setQuery('');
  };

  return (
    <div ref={ref} className="relative w-full">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => query.trim().length >= 2 && setOpen(true)}
        placeholder="Buscar apostila, aluno, aviso ou material…"
        aria-label="Busca global da administração"
        className="h-10 w-full rounded-md border border-border/50 bg-muted/50 pl-9 pr-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      {query && (
        <button type="button" aria-label="Limpar busca global" className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground" onClick={() => { setQuery(''); setResults([]); }}>
          <X className="mx-auto h-3.5 w-3.5" />
        </button>
      )}
      {open && query.trim().length >= 2 && (
        <div className="absolute top-full z-50 mt-2 max-h-[70vh] w-full overflow-auto rounded-lg border border-border bg-card shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">{searched ? `Nada encontrado para “${query.trim()}”.` : 'Buscando…'}</p>
          ) : results.map((r) => {
            const Icon = KIND_META[r.kind].icon;
            return (
              <button key={`${r.kind}-${r.id}`} type="button" onClick={() => go(r)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs hover:bg-accent">
                <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{KIND_META[r.kind].label}{r.hint ? ` · ${r.hint}` : ''}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
