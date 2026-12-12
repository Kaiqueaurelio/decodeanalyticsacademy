import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { CheckCircle2, MessageSquareWarning, Save, Rocket, ArrowLeft, UserPlus, UserMinus } from 'lucide-react';

type Review = { verdict: string; notes: string | null; created_at: string; reviewer: string };
type QueueItem = { id: string; title: string; category: string; semester: number | null; status: string; published: boolean; updated_at: string; content_length: number; page_count: number; reviews: Review[] | null };
type Detail = { id: string; title: string; category: string | null; content: string | null; published: boolean; status: string; pages: { id: string; title: string; content: string | null }[] };
type Reviewer = { user_id: string; full_name: string | null; email: string | null; ra: string | null };

const VERDICT: Record<string, string> = { approved: 'Aprovada', changes_requested: 'Pede correção', corrected: 'Corrigida' };
const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

export default function RevisaoPage() {
  const { isAdmin } = useAuth();
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [target, setTarget] = useState<string>('main');
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [newReviewer, setNewReviewer] = useState('');

  const loadQueue = async () => {
    const { data, error } = await rpc('get_review_queue');
    if (error) {
      const message = String(error.message || '');
      const notAuthorized = /not authorized|permission denied|unauthorized/i.test(message);
      // Admin nunca deve ver "só revisores convidados": se a função falhar
      // para ele, é indisponibilidade/migração, não falta de convite.
      if (notAuthorized && !isAdmin) {
        setDenied(true);
        setLoadError(null);
      } else {
        setDenied(false);
        setLoadError('A fila de revisão não pôde ser consultada agora. Tente novamente; se continuar, a função de revisão precisa ser verificada no servidor.');
      }
      setQueue([]);
      return;
    }
    setDenied(false);
    setLoadError(null);
    setQueue((data as QueueItem[]) || []);
  };
  const loadReviewers = async () => {
    if (!isAdmin) return;
    const { data } = await rpc('admin_list_reviewers');
    setReviewers((data as Reviewer[]) || []);
  };
  useEffect(() => { loadQueue(); }, []);
  useEffect(() => { loadReviewers(); /* eslint-disable-next-line */ }, [isAdmin]);

  const grouped = useMemo(() => {
    const m = new Map<string, QueueItem[]>();
    (queue || []).filter((q) => `${q.title} ${q.category}`.toLowerCase().includes(filter.toLowerCase()))
      .forEach((q) => m.set(q.category, [...(m.get(q.category) || []), q]));
    return [...m.entries()];
  }, [queue, filter]);

  const open = async (id: string) => {
    const { data, error } = await rpc('get_review_apostila', { _apostila_id: id });
    if (error || !data) { toast.error('Não foi possível abrir a apostila.'); return; }
    setDetail(data as Detail); setTarget('main'); setDraft((data as Detail).content || ''); setNotes('');
  };
  const pickTarget = (t: string) => {
    if (!detail) return;
    setTarget(t);
    setDraft(t === 'main' ? detail.content || '' : detail.pages.find((p) => p.id === t)?.content || '');
  };
  const original = detail ? (target === 'main' ? detail.content || '' : detail.pages.find((p) => p.id === target)?.content || '') : '';

  const submit = async (verdict: 'approved' | 'changes_requested' | 'corrected') => {
    if (!detail) return;
    if (verdict === 'changes_requested' && !notes.trim()) { toast.error('Descreva o que precisa ser corrigido.'); return; }
    setBusy(true);
    const changed = draft !== original;
    const { error } = await rpc('submit_apostila_review', {
      _apostila_id: detail.id, _verdict: changed ? 'corrected' : verdict, _notes: notes.trim() || null,
      _content: changed ? draft : null, _page_id: changed && target !== 'main' ? target : null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(changed ? 'Correção salva e revisão registrada.' : 'Revisão registrada.');
    await open(detail.id); loadQueue();
  };
  const release = async () => {
    if (!detail) return;
    setBusy(true);
    const { error } = await rpc('admin_release_apostila', { _apostila_id: detail.id });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Apostila liberada para os alunos.');
    setDetail(null); loadQueue();
  };
  const setReviewer = async (who: string, enabled: boolean) => {
    if (!who.trim()) return;
    const { error } = await rpc('admin_set_reviewer', { _email: who, _enabled: enabled });
    if (error) { toast.error(error.message); return; }
    toast.success(enabled ? 'Revisor adicionado.' : 'Revisor removido.');
    setNewReviewer(''); loadReviewers();
  };

  if (denied) return (
    <div className="mx-auto max-w-xl p-6 text-center">
      <h1 className="text-xl font-bold text-foreground">Revisão de apostilas</h1>
      <p className="mt-2 text-sm text-muted-foreground">Esta área é só para revisores convidados pelo administrador.</p>
    </div>
  );

  if (loadError) return (
    <div className="mx-auto max-w-xl space-y-4 p-6 text-center" role="alert">
      <h1 className="text-xl font-bold text-foreground">Revisão de apostilas</h1>
      <p className="text-sm text-muted-foreground">{loadError}</p>
      <Button onClick={() => { setQueue(null); void loadQueue(); }}>Tentar novamente</Button>
    </div>
  );

  if (detail) {
    const lastReviews = queue?.find((q) => q.id === detail.id)?.reviews || [];
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Button variant="ghost" size="sm" onClick={() => setDetail(null)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar à fila</Button>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{detail.category || 'Sem disciplina'}</p>
          <h1 className="text-2xl font-bold text-foreground">{detail.title}</h1>
        </div>
        {detail.pages.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={target === 'main' ? 'default' : 'outline'} onClick={() => pickTarget('main')}>Texto principal</Button>
            {detail.pages.map((p, i) => (
              <Button key={p.id} size="sm" variant={target === p.id ? 'default' : 'outline'} onClick={() => pickTarget(p.id)}>{p.title || `Página ${i + 1}`}</Button>
            ))}
          </div>
        )}
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-[50vh] font-mono text-sm" aria-label="Conteúdo para revisar" />
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações para o autor (o que está errado, o que corrigiu)…" className="min-h-24" />
        <div className="flex flex-wrap gap-2">
          {draft !== original ? (
            <Button disabled={busy} onClick={() => submit('corrected')}><Save className="mr-1 h-4 w-4" />Salvar correção</Button>
          ) : (
            <>
              <Button disabled={busy} onClick={() => submit('approved')}><CheckCircle2 className="mr-1 h-4 w-4" />Aprovar</Button>
              <Button disabled={busy} variant="outline" onClick={() => submit('changes_requested')}><MessageSquareWarning className="mr-1 h-4 w-4" />Pedir correção</Button>
            </>
          )}
          {isAdmin && <Button disabled={busy} variant="secondary" onClick={release}><Rocket className="mr-1 h-4 w-4" />Liberar para alunos</Button>}
        </div>
        {lastReviews.length > 0 && (
          <div className="space-y-2 border-t border-border pt-4">
            <h2 className="text-sm font-semibold text-foreground">Histórico de revisões</h2>
            {lastReviews.map((r, i) => (
              <div key={i} className="rounded-md border border-border p-3 text-sm">
                <div className="flex items-center gap-2"><Badge variant="outline">{VERDICT[r.verdict] || r.verdict}</Badge><span className="text-muted-foreground">{r.reviewer} · {new Date(r.created_at).toLocaleString('pt-BR')}</span></div>
                {r.notes && <p className="mt-1 whitespace-pre-wrap text-foreground">{r.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Revisão de apostilas</h1>
        <p className="text-sm text-muted-foreground">Apostilas ainda não liberadas, por disciplina. Revise, corrija e aprove antes de chegar aos alunos.</p>
      </div>
      {isAdmin && (
        <section className="space-y-2 rounded-md border border-border p-4">
          <h2 className="text-sm font-semibold text-foreground">Revisores</h2>
          <div className="flex gap-2">
            <Input value={newReviewer} onChange={(e) => setNewReviewer(e.target.value)} placeholder="E-mail ou RA do colega" />
            <Button onClick={() => setReviewer(newReviewer, true)}><UserPlus className="mr-1 h-4 w-4" />Adicionar</Button>
          </div>
          {reviewers.map((r) => (
            <div key={r.user_id} className="flex items-center justify-between text-sm">
              <span className="text-foreground">{r.full_name || r.email} <span className="text-muted-foreground">{r.ra || r.email}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setReviewer(r.email || r.ra || '', false)}><UserMinus className="h-4 w-4" /></Button>
            </div>
          ))}
        </section>
      )}
      <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar por disciplina ou título" />
      {queue === null && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {queue && grouped.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma apostila aguardando revisão.</p>}
      {grouped.map(([cat, items]) => (
        <section key={cat} className="space-y-2">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{cat} · {items.length}</h2>
          {items.map((q) => {
            const last = q.reviews?.[0];
            return (
              <button key={q.id} onClick={() => open(q.id)} className="flex w-full items-center justify-between gap-3 rounded-md border border-border p-3 text-left hover:bg-muted">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{q.title}</p>
                  <p className="text-xs text-muted-foreground">{q.page_count} página(s) · {Math.round(q.content_length / 1000)}k caracteres · {q.semester ? `${q.semester}º sem.` : 'sem semestre'}</p>
                </div>
                <Badge variant={last?.verdict === 'approved' ? 'default' : 'outline'}>{last ? VERDICT[last.verdict] : 'Sem revisão'}</Badge>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
