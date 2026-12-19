import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, RefreshCw, Check, Search, TriangleAlert } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ALERT_HINT, ALERT_LABEL, useSecurityAlerts, type SecurityAlertKind } from '@/hooks/useSecurityAlerts';
import { SECURITY_COPY } from '@/lib/security-copy';
import { supabase } from '@/integrations/supabase/client';
import { Skeleton } from '@/components/ui/skeleton';

const FILTERS: { id: 'open' | 'critical' | 'all'; label: string }[] = [
  { id: 'open', label: 'Em aberto' },
  { id: 'critical', label: 'Críticos' },
  { id: 'all', label: 'Todos' },
];

const KIND_STYLE: Record<SecurityAlertKind, string> = {
  privilege_escalation: 'border-destructive/40 bg-destructive/10 text-destructive',
  authz_denied: 'border-primary/40 bg-primary/10 text-primary',
  scope_violation: 'border-accent/40 bg-accent/10 text-accent-foreground',
};

function formatDate(value: string) {
  try {
    return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return value;
  }
}

type LoginFailure = { id: string; created_at: string | null; identifier: string | null };

export function SecurityAlertsPanel() {
  // Falhas de login vivem no log de auditoria (audit_logs/login_failed,
  // gravadas pela função ra-auth), NÃO em security_notifications. Sem esta
  // leitura, o painel dizia "0 alertas" com falhas de login no log.
  const [loginFailures, setLoginFailures] = useState<LoginFailure[] | null>(null);
  const [loginFailureTotal, setLoginFailureTotal] = useState<number | null>(null);
  const [loginFailureError, setLoginFailureError] = useState(false);

  const loadLoginFailures = useCallback(async () => {
    const { data, error, count } = await supabase
      .from('audit_logs')
      .select('id, created_at, metadata', { count: 'exact' })
      .eq('event_type', 'login_failed')
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) { setLoginFailureError(true); return; }
    setLoginFailureError(false);
    setLoginFailureTotal(count ?? (data || []).length);
    setLoginFailures((data || []).map((row) => {
      const metadata = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? row.metadata as Record<string, unknown>
        : null;
      return {
        id: row.id,
        created_at: row.created_at,
        // Só o identificador tentado; IP nunca é exibido.
        identifier: typeof metadata?.identifier === 'string' ? metadata.identifier : null,
      };
    }));
  }, []);

  useEffect(() => { void loadLoginFailures(); }, [loadLoginFailures]);

  const { alerts, loading, error, reload, acknowledge, acknowledgeAll, openCount, criticalCount } =
    useSecurityAlerts({ enabled: true, notify: true });
  const [filter, setFilter] = useState<'open' | 'critical' | 'all'>('open');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filter === 'open' && a.acknowledged) return false;
      if (filter === 'critical' && (a.acknowledged || a.severity !== 'critical')) return false;
      if (!q) return true;
      return (
        (a.tool_name ?? '').toLowerCase().includes(q) ||
        (a.reason ?? '').toLowerCase().includes(q) ||
        (a.user_id ?? '').toLowerCase().includes(q) ||
        (a.request_id ?? '').toLowerCase().includes(q) ||
        (ALERT_LABEL[a.kind] ?? '').toLowerCase().includes(q)
      );
    });
  }, [alerts, filter, query]);

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Alertas de Segurança Acadêmica
            </CardTitle>
            <p className="mt-1 max-w-xl text-xs text-muted-foreground">
              {SECURITY_COPY.alertsDescription}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { void reload(); void loadLoginFailures(); }} disabled={loading}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Atualizar
            </Button>
            <Button size="sm" onClick={() => void acknowledgeAll()} disabled={openCount === 0}>
              <Check className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
              Tratar todos
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={criticalCount > 0 ? 'destructive' : 'secondary'}>
            {criticalCount} crítico{criticalCount === 1 ? '' : 's'}
          </Badge>
          <Badge variant="outline">{loading && alerts.length === 0 ? '—' : openCount} alerta(s) de autorização em aberto</Badge>
          <Badge variant={loginFailureTotal ? 'destructive' : 'outline'}>
            {loginFailureTotal === null ? '—' : loginFailureTotal} falha(s) de login no log
          </Badge>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'default' : 'outline'}
                onClick={() => setFilter(f.id)}
                className="min-h-[36px]"
              >
                {f.label}
              </Button>
            ))}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar ação, motivo ou usuário"
                aria-label="Buscar alertas de segurança"
                className="h-9 w-56 pl-8"
              />
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {!error && loading && alerts.length === 0 && (
          <div className="space-y-2" role="status" aria-label="Carregando alertas de segurança">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        )}

        {!error && !loading && filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center">
            <ShieldCheck className="h-6 w-6 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
            <p className="text-sm font-medium">Nenhum alerta de autorização {filter === 'all' ? 'registrado' : 'em aberto'}</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Tentativas recusadas pelo servidor aparecem aqui em tempo real. Falhas de login ficam no log abaixo — são registros separados.
            </p>
          </div>
        )}

        {filtered.length > 0 && (
          <ScrollArea className="h-[520px] pr-2">
            <ul className="space-y-3">
              {filtered.map((a) => (
                <li
                  key={a.id}
                  className={`rounded-lg border p-3 ${a.acknowledged ? 'opacity-60' : ''} ${
                    a.severity === 'critical' ? 'border-destructive/40' : 'border-border'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_STYLE[a.kind]}`}>
                          {ALERT_LABEL[a.kind] ?? 'Alerta'}
                        </span>
                        {a.severity === 'critical' && (
                          <Badge variant="destructive" className="gap-1">
                            <TriangleAlert className="h-3 w-3" aria-hidden="true" /> Crítico
                          </Badge>
                        )}
                        {a.occurrences > 1 && (
                          <Badge variant="secondary">{a.occurrences} tentativas</Badge>
                        )}
                        <span className="text-[11px] text-muted-foreground">{formatDate(a.created_at)}</span>
                      </div>
                      <p className="break-words text-sm font-medium">
                        {a.tool_name ?? 'Ação desconhecida'}
                      </p>
                      <p className="break-words text-xs text-muted-foreground">
                        {a.reason ?? ALERT_HINT[a.kind]}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Perfil: {a.user_role ?? '—'} · Escopo: {a.content_scope ?? '—'} · Usuário:{' '}
                        <span className="font-mono">{(a.user_id ?? '—').slice(0, 8)}</span> · Requisição:{' '}
                        <span className="font-mono">{(a.request_id ?? '—').slice(0, 8)}</span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={a.acknowledged ? 'outline' : 'secondary'}
                      onClick={() => void acknowledge(a.id, !a.acknowledged)}
                      className="min-h-[36px]"
                    >
                      {a.acknowledged ? 'Reabrir' : 'Marcar como tratado'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}

        <section className="mt-6 space-y-2" aria-label="Falhas de login registradas no log">
          <h3 className="text-sm font-semibold">
            Falhas de login no log{loginFailureTotal !== null ? ` (${loginFailureTotal})` : ''}
          </h3>
          {loginFailureError && (
            <p className="text-xs text-destructive">Não foi possível consultar o log de falhas de login. Isso não significa que não existam falhas.</p>
          )}
          {!loginFailureError && loginFailures === null && (
            <div className="space-y-2" role="status" aria-label="Carregando falhas de login">
              {[1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          )}
          {loginFailures !== null && loginFailures.length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhuma falha de login registrada no log de auditoria.</p>
          )}
          {loginFailures !== null && loginFailures.length > 0 && (
            <ul className="space-y-1.5">
              {loginFailures.map((failure) => (
                <li key={failure.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs">
                  <span className="font-medium">Falha de login{failure.identifier ? <> · <span className="font-mono">{failure.identifier}</span></> : ''}</span>
                  <span className="text-muted-foreground">{failure.created_at ? formatDate(failure.created_at) : '—'}</span>
                </li>
              ))}
            </ul>
          )}
          {loginFailureTotal !== null && loginFailures !== null && loginFailureTotal > loginFailures.length && (
            <p className="text-[11px] text-muted-foreground">Mostrando as {loginFailures.length} mais recentes de {loginFailureTotal}. Histórico completo na Auditoria Acadêmica (filtro “Falha de Login”).</p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

export default SecurityAlertsPanel;
