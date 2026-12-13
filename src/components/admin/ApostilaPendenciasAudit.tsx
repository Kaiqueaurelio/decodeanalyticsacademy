import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { auditApostilaPendencias, countByApostila, type ApostilaPendencia } from '@/lib/apostila-pendencias';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Auditoria de pendências de TODAS as apostilas: glossário, exercícios e materiais. */
export function ApostilaPendenciasAudit({ filter = '' }: { filter?: string }) {
  const [rows, setRows] = useState<ApostilaPendencia[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    const [aps, exs, mats, pages] = await Promise.all([
      supabase.from('apostilas').select('id, title, category, published, content').order('title').limit(500),
      supabase.from('exercises').select('apostila_id').limit(5000),
      supabase.from('apostila_materials').select('apostila_id').limit(5000),
      supabase.from('apostila_pages').select('apostila_id, title, content').limit(5000),
    ]);
    // Glossário pode estar numa página da apostila, não só no conteúdo principal.
    const pageText: Record<string, string> = {};
    for (const pg of pages.data || []) {
      pageText[pg.apostila_id] = `${pageText[pg.apostila_id] || ''} ${pg.title || ''} ${pg.content || ''}`;
    }
    const withPages = (aps.data || []).map((a) => ({ ...a, content: `${a.content || ''} ${pageText[a.id] || ''}` }));
    if (aps.error) { setError(aps.error.message); return; }
    setRows(auditApostilaPendencias(withPages, countByApostila(exs.data || []), countByApostila(mats.data || [])));
  };

  useEffect(() => { void load(); }, []);

  const incomplete = rows?.filter((r) => r.missing.length > 0) || [];
  // O filtro da tela (Verificar Apostilas) vale também aqui: título, matéria,
  // pendência (ex.: "glossário") e status publicado/rascunho.
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const query = normalize(filter.trim());
  const terms = query.split(/\s+/).filter(Boolean);
  const visibleRows = !rows ? [] : terms.length === 0 ? rows : rows.filter((r) => {
    const haystack = normalize(
      [r.title, r.category, r.published ? 'publicada' : 'rascunho', ...r.missing]
        .filter(Boolean)
        .join(' '),
    );
    return terms.every((term) => haystack.includes(term));
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">
          Pendências por apostila{rows ? ` — ${incomplete.length} de ${rows.length} incompletas` : ''}
          {rows && query ? ` · ${visibleRows.length} no filtro` : ''}
        </CardTitle>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Reauditar
        </Button>
      </CardHeader>
      <CardContent>
        {error && <p className="text-sm text-destructive">Erro ao auditar: {error}</p>}
        {!rows && !error && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Auditando todas as apostilas…
          </p>
        )}
        {rows && (
          <div className="max-h-[480px] space-y-1 overflow-y-auto pr-1">
            {visibleRows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhuma apostila encontrada para o filtro atual.
              </p>
            )}
            {visibleRows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
                <span className="text-xs text-muted-foreground">{r.category || 'Sem matéria'}</span>
                <Badge variant={r.published ? 'default' : 'secondary'}>{r.published ? 'Publicada' : 'Rascunho'}</Badge>
                {r.missing.length === 0
                  ? <Badge variant="outline">Completa</Badge>
                  : r.missing.map((m) => (
                    <Link key={m} to={m.startsWith('Exercícios') ? '/admin?tab=exercises' : `/admin/apostilas/${r.id}`} title="Resolver agora">
                      <Badge variant="destructive" className="cursor-pointer hover:opacity-80">{m}</Badge>
                    </Link>
                  ))}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
