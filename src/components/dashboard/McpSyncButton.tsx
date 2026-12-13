import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { SUPABASE_URL, supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useQueryClient } from '@tanstack/react-query';

const SYNC_TIMEOUT_MS = 15_000;

/** MCP ausente/sem método de sincronização neste ambiente (não é falha do aluno). */
class McpNotConfiguredError extends Error {}

export function McpSyncButton() {
  const { user } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const queryClient = useQueryClient();

  const refreshLocalData = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['apostilas'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] }),
      queryClient.invalidateQueries({ queryKey: ['user-profile'] }),
    ]);

  const handleSync = async () => {
    if (syncing) return;
    if (!user) {
      toast.error('Você precisa estar conectado', {
        description: 'Faça login para sincronizar seus dados.',
        icon: <AlertCircle className="h-4 w-4 text-destructive" />,
      });
      return;
    }

    setSyncing(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);

    try {
      // 1. Endpoint do MCP das configurações (ou o padrão da plataforma).
      const { data: setting, error: settingError } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'mcp_endpoint_url')
        .abortSignal(controller.signal)
        .maybeSingle();

      if (settingError) throw settingError;

      const endpoint = String(setting?.value || `${SUPABASE_URL}/functions/v1/mcp`).trim();
      try {
        new URL(endpoint);
      } catch {
        throw new McpNotConfiguredError('Endpoint MCP configurado é inválido.');
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error('Sessão expirada', {
          description: 'Faça login novamente para sincronizar seus dados.',
          icon: <AlertCircle className="h-4 w-4 text-destructive" />,
        });
        return;
      }

      // 2. Chamar o endpoint MCP. Ele responde JSON-RPC: um HTTP 200 com
      // `error` no corpo NÃO é sucesso (ex.: método de sync inexistente).
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'sync-student-data',
          method: 'sync/student-data',
          params: { userId: user.id },
        }),
      });

      const payload = await response.json().catch(() => null);
      const rpcError = payload?.error as { code?: number; message?: string } | undefined;

      if (response.status === 404 || response.status === 501 || rpcError?.code === -32601) {
        throw new McpNotConfiguredError(
          rpcError?.message || `Endpoint MCP respondeu ${response.status}.`,
        );
      }
      if (!response.ok || rpcError) {
        throw new Error(rpcError?.message || `Erro na sincronização: ${response.status}`);
      }

      // 3. Sucesso confirmado pelo MCP: atualizar a UI.
      await refreshLocalData();
      toast.success('Sincronização concluída!', {
        description: 'Seus dados e apostilas foram atualizados via MCP.',
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      });
    } catch (err) {
      if (err instanceof McpNotConfiguredError) {
        // Honesto: sem MCP de sincronização, atualiza direto da plataforma
        // em vez de fingir que sincronizou via MCP.
        console.warn('MCP de sincronização não configurado:', err.message);
        await refreshLocalData().catch(() => undefined);
        toast.warning('Sincronização via MCP não configurada', {
          description:
            'O servidor MCP não oferece sincronização neste ambiente. Atualizamos seus dados direto da plataforma.',
          icon: <AlertCircle className="h-4 w-4 text-amber-500" />,
        });
      } else if (controller.signal.aborted) {
        toast.error('A sincronização demorou demais', {
          description: `Cancelamos após ${SYNC_TIMEOUT_MS / 1000} segundos para não travar a tela. Seus dados atuais foram mantidos; tente novamente.`,
          icon: <AlertCircle className="h-4 w-4 text-destructive" />,
        });
      } else {
        console.error('MCP Sync Error:', err);
        toast.error('Falha na sincronização', {
          description:
            err instanceof Error && err.message
              ? `${err.message} Seus dados atuais foram mantidos.`
              : 'Não foi possível conectar ao endpoint MCP. Seus dados atuais foram mantidos.',
          icon: <AlertCircle className="h-4 w-4 text-destructive" />,
        });
      }
    } finally {
      window.clearTimeout(timeoutId);
      setSyncing(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleSync}
      disabled={syncing}
      aria-busy={syncing}
      className="h-8 rounded-xl border-primary/20 bg-primary/5 hover:bg-primary/10 text-[10px] font-bold uppercase tracking-wider gap-2 transition-all active:scale-95"
    >
      {syncing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {syncing ? 'Sincronizando...' : 'Sincronizar Dados'}
    </Button>
  );
}
