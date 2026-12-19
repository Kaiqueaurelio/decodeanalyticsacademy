import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Atualizar dados: o servidor MCP não oferece sincronização neste
 * ambiente (endpoint indisponível), então a ação é honesta — recarrega
 * os dados direto da plataforma, sem prometer sincronização via MCP.
 */
export function McpSyncButton() {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const queryClient = useQueryClient();

  const handleRefresh = async () => {
    if (refreshing) return;
    if (!user) {
      toast.error('Você precisa estar conectado', {
        description: 'Faça login para atualizar seus dados.',
        icon: <AlertCircle className="h-4 w-4 text-destructive" />,
      });
      return;
    }
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['apostilas'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] }),
        queryClient.invalidateQueries({ queryKey: ['user-profile'] }),
      ]);
      toast.success('Dados atualizados', {
        description: 'Recarregamos suas informações direto da plataforma.',
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      });
    } catch {
      toast.error('Não foi possível atualizar agora', {
        description: 'Seus dados atuais foram mantidos. Tente novamente em instantes.',
        icon: <AlertCircle className="h-4 w-4 text-destructive" />,
      });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleRefresh}
      disabled={refreshing}
      aria-busy={refreshing}
      className="h-8 rounded-xl border-primary/20 bg-primary/5 hover:bg-primary/10 text-[10px] font-bold uppercase tracking-wider gap-2 transition-all active:scale-95"
    >
      {refreshing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {refreshing ? 'Atualizando...' : 'Atualizar dados'}
    </Button>
  );
}
