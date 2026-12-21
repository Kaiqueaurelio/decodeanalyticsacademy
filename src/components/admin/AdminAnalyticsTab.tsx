import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, BookOpen, Activity, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

type Row = { apostila_id: string; user_id: string; updated_at?: string; viewed_at?: string; status?: string };
type Ranked = { id: string; title: string; count: number };

function rank(rows: Row[], titles: Map<string, string>, limit = 5): Ranked[] {
  const counts = new Map<string, number>();
  rows.forEach((r) => counts.set(r.apostila_id, (counts.get(r.apostila_id) || 0) + 1));
  return [...counts.entries()]
    .map(([id, count]) => ({ id, title: titles.get(id) || 'Apostila removida', count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/**
 * Relatório simples da Administração — só dados reais já registrados:
 * alunos cadastrados, atividade recente (progresso de leitura), apostilas
 * mais abertas (apostila_views) e onde os alunos param (progresso iniciado
 * e não concluído há mais de 7 dias). Sem dado = mostra zero/“sem registros”.
 */
export const AdminAnalyticsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalUsers, setTotalUsers] = useState(0);
  const [active7, setActive7] = useState(0);
  const [active30, setActive30] = useState(0);
  const [mostRead, setMostRead] = useState<Ranked[]>([]);
  const [stuck, setStuck] = useState<Ranked[]>([]);
  const [completions, setCompletions] = useState(0);

  useEffect(() => {
    async function fetchStats() {
      try {
        const now = Date.now();
        const d7 = new Date(now - 7 * 864e5).toISOString();
        const d30 = new Date(now - 30 * 864e5).toISOString();
        const [usersRes, apostilasRes, viewsRes, progressRes, completionsRes] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('apostilas').select('id, title').limit(500),
          supabase.from('apostila_views').select('apostila_id, user_id, viewed_at').order('viewed_at', { ascending: false }).limit(2000),
          (supabase.from as any)('apostila_page_progress').select('apostila_id, user_id, status, updated_at').order('updated_at', { ascending: false }).limit(2000),
          supabase.from('apostila_completions').select('id', { count: 'exact', head: true }),
        ]);
        const firstError = [usersRes, apostilasRes, viewsRes, progressRes, completionsRes].find((r) => r.error)?.error;
        if (firstError) throw firstError;

        const titles = new Map((apostilasRes.data || []).map((a) => [a.id, a.title]));
        const progress = (progressRes.data || []) as unknown as Row[];
        const views = (viewsRes.data || []) as unknown as Row[];

        setTotalUsers(usersRes.count ?? 0);
        setCompletions(completionsRes.count ?? 0);
        setActive7(new Set(progress.filter((p) => (p.updated_at || '') >= d7).map((p) => p.user_id)).size);
        setActive30(new Set(progress.filter((p) => (p.updated_at || '') >= d30).map((p) => p.user_id)).size);
        setMostRead(rank(views, titles));
        // Onde travam: progresso iniciado, não concluído e parado há +7 dias.
        const stuckPairs = [...new Map(progress
          .filter((p) => p.status === 'in_progress' && (p.updated_at || '') < d7)
          .map((p) => [`${p.user_id}:${p.apostila_id}`, p])).values()];
        setStuck(rank(stuckPairs, titles));
      } catch (err) {
        console.error('Error fetching report:', err);
        setError('Não foi possível carregar o relatório agora. Tente atualizar a página.');
      } finally {
        setLoading(false);
      }
    }
    void fetchStats();
  }, []);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Carregando relatório…</div>;
  if (error) return <div className="p-8 text-center text-destructive" role="alert">{error}</div>;

  const list = (items: Ranked[], unit: string, empty: string) => (
    items.length === 0
      ? <p className="text-sm text-muted-foreground">{empty}</p>
      : <ol className="space-y-2 text-sm">
          {items.map((item, i) => (
            <li key={item.id} className="flex items-center justify-between gap-3 border-b border-border/50 pb-2 last:border-0">
              <span className="min-w-0 truncate">{i + 1}. {item.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{item.count} {unit}</span>
            </li>
          ))}
        </ol>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Relatório</h2>
        <p className="text-sm text-muted-foreground">Alunos ativos, apostilas mais abertas e onde os alunos param — direto dos registros do app.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Users, label: 'Alunos cadastrados', value: totalUsers, sub: 'Contas na plataforma' },
          { icon: Activity, label: 'Ativos nos últimos 7 dias', value: active7, sub: 'Leram alguma apostila' },
          { icon: Activity, label: 'Ativos nos últimos 30 dias', value: active30, sub: 'Leram alguma apostila' },
          { icon: BookOpen, label: 'Apostilas concluídas', value: completions, sub: 'Conclusões registradas' },
        ].map((s) => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              <s.icon className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{s.value}</div>
              <p className="mt-1 text-xs text-muted-foreground">{s.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-lg">Apostilas mais abertas</CardTitle></CardHeader>
          <CardContent>{list(mostRead, 'aberturas', 'Nenhuma abertura registrada ainda.')}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><AlertCircle className="h-4 w-4 text-amber-500" /> Onde os alunos param</CardTitle>
            <p className="text-xs text-muted-foreground">Começaram, não concluíram e estão parados há mais de 7 dias.</p>
          </CardHeader>
          <CardContent>{list(stuck, 'alunos parados', 'Ninguém parado há mais de 7 dias.')}</CardContent>
        </Card>
      </div>
    </div>
  );
};
