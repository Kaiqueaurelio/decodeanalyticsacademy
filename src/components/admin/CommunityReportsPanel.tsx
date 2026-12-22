import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Check, Flag, Loader2, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// Denúncias pendentes da Comunidade (community_post_reports).
// A leitura e a atualização são só da Administração pela RLS da tabela;
// este painel apenas lista o que está pendente e grava a decisão.
interface Report {
  id: string;
  post_id: string;
  reporter_id: string;
  reason: string | null;
  status: string;
  created_at: string;
  postContent: string;
  postAuthor: string;
  reporter: string;
}

const formatTime = (d: string) => {
  try { return formatDistanceToNow(new Date(d), { addSuffix: true, locale: ptBR }); }
  catch { return ''; }
};

export function CommunityReportsPanel() {
  const { user } = useAuth();
  const [items, setItems] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('community_post_reports' as any)
      .select('id, post_id, reporter_id, reason, status, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      // Erro de consulta não vira "nenhuma denúncia" (vazio falso).
      setLoadError(true);
      setLoading(false);
      return;
    }
    setLoadError(false);

    const list = (data as any[]) || [];
    if (!list.length) { setItems([]); setLoading(false); return; }

    const postIds = [...new Set(list.map(r => r.post_id))];
    const { data: posts } = await supabase.from('community_posts' as any)
      .select('id, user_id, content').in('id', postIds);
    const postMap = new Map(((posts as any[]) || []).map(p => [p.id, p]));

    const userIds = [...new Set([
      ...list.map(r => r.reporter_id),
      ...((posts as any[]) || []).map(p => p.user_id),
    ])];
    const { data: profiles } = await supabase.from('profiles')
      .select('user_id, full_name, email').in('user_id', userIds);
    const profileMap = new Map((profiles || []).map(p => [p.user_id, p]));
    const nameOf = (id: string) => {
      const profile = profileMap.get(id);
      return profile?.full_name || profile?.email || 'Aluno';
    };

    setItems(list.map(r => ({
      ...r,
      postContent: postMap.get(r.post_id)?.content || '(publicação não encontrada — pode ter sido excluída)',
      postAuthor: postMap.get(r.post_id) ? nameOf(postMap.get(r.post_id).user_id) : 'Aluno',
      reporter: nameOf(r.reporter_id),
    })));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const decide = async (report: Report, status: 'reviewed' | 'dismissed') => {
    if (updatingId) return;
    setUpdatingId(report.id);
    const { data, error } = await supabase.from('community_post_reports' as any)
      .update({
        status,
        reviewed_by: user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      } as any)
      .eq('id', report.id)
      .select('id')
      .maybeSingle();
    setUpdatingId(null);
    if (error || !data) {
      toast.error('Não foi possível gravar a decisão agora. Tente novamente.');
      return;
    }
    setItems(prev => prev.filter(item => item.id !== report.id));
    toast.success(status === 'reviewed' ? 'Denúncia marcada como revisada' : 'Denúncia descartada');
  };

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-4">
        <Flag className="h-4 w-4 text-primary" />
        <h3 className="font-display text-base">Denúncias da Comunidade</h3>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-9 gap-1.5 text-xs"
          aria-label="Atualizar denúncias pendentes"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" /> Atualizar
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : loadError ? (
        <div className="text-center py-8">
          <p className="text-sm font-medium">Não foi possível carregar as denúncias agora.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Isso não quer dizer que não haja denúncias pendentes — tente de novo.
          </p>
          <Button size="sm" variant="outline" className="mt-4" onClick={load}>
            Tentar novamente
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-8">
          Nenhuma denúncia pendente.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map(report => (
            <div key={report.id} className="p-3 rounded-lg bg-secondary/30 border border-border/40">
              <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
                <div className="min-w-0">
                  <p className="text-sm font-semibold break-words">
                    Publicação de {report.postAuthor}
                  </p>
                  <p className="text-[11px] text-muted-foreground break-words">
                    Denunciada por {report.reporter} · {formatTime(report.created_at)}
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button
                    size="sm"
                    className="h-9 gap-1"
                    disabled={updatingId === report.id}
                    aria-label={`Marcar denúncia da publicação de ${report.postAuthor} como revisada`}
                    onClick={() => decide(report, 'reviewed')}
                  >
                    {updatingId === report.id
                      ? <Loader2 className="h-3 w-3 animate-spin" />
                      : <Check className="h-3 w-3" />}
                    Revisada
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 gap-1 text-destructive hover:text-destructive"
                    disabled={updatingId === report.id}
                    aria-label={`Descartar denúncia da publicação de ${report.postAuthor}`}
                    onClick={() => decide(report, 'dismissed')}
                  >
                    <X className="h-3 w-3" /> Descartar
                  </Button>
                </div>
              </div>
              <p className="text-xs text-foreground/80 leading-relaxed whitespace-pre-line break-words">
                "{report.postContent}"
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground break-words">
                Motivo: {report.reason?.trim() ? report.reason : 'sem motivo informado'}
              </p>
              <a
                className="mt-1 inline-block text-[11px] font-medium text-primary underline-offset-2 hover:underline"
                href={`/comunidade#post-${report.post_id}`}
              >
                Ver na Comunidade
              </a>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
