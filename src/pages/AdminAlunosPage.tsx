import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { ArrowLeft, Pencil, Search } from 'lucide-react';
import { BY_SEMESTER } from '@/lib/subject-semester-map';
import { isTestAccount } from '@/lib/test-account';
import { Skeleton } from '@/components/ui/skeleton';

type Student = {
  user_id: string; full_name: string | null; email: string | null; ra: string | null; semester: number | null;
  is_blocked: boolean; is_admin: boolean; last_sign_in_at: string | null; confirmed: boolean;
  semesters: number[]; subjects: string[];
};
const rpc = (n: string, a?: Record<string, unknown>) => (supabase.rpc as any)(n, a);

export default function AdminAlunosPage() {
  const navigate = useNavigate();
  const [list, setList] = useState<Student[] | null>(null);
  const [q, setQ] = useState('');
  const [semFilter, setSemFilter] = useState<number | null>(null);
  const [edit, setEdit] = useState<Student | null>(null);
  const [sems, setSems] = useState<number[]>([]);
  const [subs, setSubs] = useState<string[]>([]);
  const [ra, setRa] = useState('');
  const [saving, setSaving] = useState(false);
  // Contas de teste ficam ocultas por padrão (marcadas, nunca apagadas).
  const [showTestAccounts, setShowTestAccounts] = useState(false);

  const load = async () => {
    const { data, error } = await rpc('admin_list_students');
    if (error) { toast.error('Não foi possível carregar os alunos.'); setList([]); return; }
    setList((data as Student[]) || []);
  };
  useEffect(() => { load(); }, []);

  const testCount = useMemo(() => (list || []).filter((s) => isTestAccount(s)).length, [list]);
  const filtered = useMemo(() => (list || []).filter((s) => {
    if (!showTestAccounts && isTestAccount(s)) return false;
    const t = `${s.full_name ?? ''} ${s.email ?? ''} ${s.ra ?? ''}`.toLowerCase();
    if (q && !t.includes(q.toLowerCase())) return false;
    if (semFilter && !(s.semesters.includes(semFilter) || s.semester === semFilter)) return false;
    return true;
  }), [list, q, semFilter, showTestAccounts]);

  const openEdit = (s: Student) => {
    setEdit(s); setRa(s.ra || '');
    setSems(s.semesters.length ? s.semesters : s.semester ? [s.semester] : []);
    setSubs(s.subjects);
  };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const available = [...sems].sort().flatMap((n) => (BY_SEMESTER[n] || []).map((s) => ({ s, n })));

  const save = async () => {
    if (!edit) return;
    setSaving(true);
    const validSubs = subs.filter((s) => available.some((a) => a.s === s));
    const { error } = await rpc('admin_update_student_access', {
      _user_id: edit.user_id, _semesters: [...sems].sort(), _subjects: validSubs, _ra: ra.trim() || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Acesso do aluno salvo. O painel dele já abre com essa seleção.');
    setEdit(null); load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <Button variant="ghost" size="sm" onClick={() => navigate('/admin')}><ArrowLeft className="mr-1 h-4 w-4" />Painel</Button>
      <div>
        <h1 className="text-2xl font-bold text-foreground">Alunos</h1>
        <p className="text-sm text-muted-foreground">Defina os semestres e matérias de cada aluno. O painel do aluno abre só com o que for escolhido aqui.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou RA" />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant={semFilter === null ? 'default' : 'outline'} onClick={() => setSemFilter(null)}>Todos</Button>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <Button key={n} size="sm" variant={semFilter === n ? 'default' : 'outline'} onClick={() => setSemFilter(n)}>{n}º</Button>
          ))}
        </div>
      </div>
      {list === null && (
        <div className="space-y-2" role="status" aria-label="Carregando alunos">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px] w-full" />)}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-muted-foreground">
          {list === null ? '— aluno(s)' : `${filtered.length} aluno(s)`}
          {testCount > 0 && !showTestAccounts ? ` · ${testCount} conta(s) de teste oculta(s)` : ''}
        </p>
        {testCount > 0 && (
          <Button size="sm" variant="outline" onClick={() => setShowTestAccounts((v) => !v)} aria-pressed={showTestAccounts}>
            {showTestAccounts ? 'Ocultar contas de teste' : `Mostrar contas de teste (${testCount})`}
          </Button>
        )}
      </div>
      <div className="space-y-2">
        {filtered.map((s) => (
          <div key={s.user_id} className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-medium text-foreground">{s.full_name || 'Sem nome'}</p>
                {isTestAccount(s) && <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30">TESTE</Badge>}
                {s.is_admin && <Badge>Admin</Badge>}
                {s.is_blocked && <Badge variant="destructive">Bloqueado</Badge>}
                {!s.confirmed && <Badge variant="outline">E-mail não confirmado</Badge>}
              </div>
              <p className="break-all text-xs text-muted-foreground">
                E-mail: {s.email || '—'} · RA: {s.ra || '—'}
              </p>
              <p className="text-xs text-muted-foreground">
                Semestres: {s.semesters.length ? s.semesters.map((n) => `${n}º`).join(', ') : s.semester ? `${s.semester}º (perfil)` : 'todos'}
                {' · '}Matérias: {s.subjects.length || 'todas'}
                {' · '}Último acesso: {s.last_sign_in_at ? new Date(s.last_sign_in_at).toLocaleDateString('pt-BR') : 'nunca'}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => openEdit(s)}><Pencil className="mr-1 h-4 w-4" />Editar acesso</Button>
          </div>
        ))}
      </div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{edit?.full_name || 'Aluno'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">E-mail de acesso</p>
                <Input value={edit?.email || ''} disabled />
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">RA de acesso</p>
                <Input value={ra} onChange={(e) => setRa(e.target.value.toUpperCase())} placeholder="Ex: G802144" />
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">Semestres</p>
              <div className="flex flex-wrap gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <Button key={n} size="sm" variant={sems.includes(n) ? 'default' : 'outline'} onClick={() => setSems(toggle(sems, n))}>{n}º</Button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">Matérias <span className="font-normal text-muted-foreground">(nenhuma marcada = todas dos semestres)</span></p>
                {available.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSubs(subs.length ? [] : available.map((a) => a.s))}>{subs.length ? 'Limpar' : 'Marcar todas'}</Button>}
              </div>
              {available.length === 0 && <p className="text-xs text-muted-foreground">Escolha um semestre para ver as matérias.</p>}
              <div className="grid gap-1 sm:grid-cols-2">
                {available.map(({ s, n }) => (
                  <label key={`${n}-${s}`} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
                    <Checkbox checked={subs.includes(s)} onCheckedChange={() => setSubs(toggle(subs, s))} />
                    <span className="text-foreground">{s}</span><span className="ml-auto font-mono text-[10px] text-muted-foreground">{n}º</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
            <Button disabled={saving} onClick={save}>Salvar acesso</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
