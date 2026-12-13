import { ShieldCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const baseClassName =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export function AuthStatusIndicator({ className }: { className?: string }) {
  const { status, isRefreshingToken, user, refreshSession } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => navigate('/login')}
            aria-label="Desconectado — ir para a tela de login"
            className={cn(
              baseClassName,
              'border-destructive/30 bg-destructive/10 text-destructive transition-colors hover:bg-destructive/20',
              className,
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Desconectado</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Você não está autenticado. Clique para entrar.</TooltipContent>
      </Tooltip>
    );
  }

  if (isRefreshingToken) {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cn(baseClassName, 'border-primary/30 bg-primary/10 text-primary', className)}
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span className="hidden sm:inline">Renovando...</span>
        <span className="sr-only">Renovando token de acesso</span>
      </span>
    );
  }

  if (status === 'authenticated') {
    const handleRefresh = async () => {
      try {
        const session = await refreshSession();
        if (session) {
          toast.success('Sessão renovada', {
            description: 'Seu acesso foi confirmado e o token foi atualizado.',
          });
        } else {
          toast.error('Não foi possível renovar a sessão', {
            description: 'Você continua conectado por enquanto; se o acesso expirar, faça login novamente.',
          });
        }
      } catch {
        toast.error('Não foi possível renovar a sessão', {
          description: 'Verifique sua conexão e tente novamente.',
        });
      }
    };

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Sessão ativa — clique para renovar a sessão agora"
            className={cn(
              baseClassName,
              'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 transition-colors hover:bg-emerald-500/20',
              className,
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sessão ativa</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Você está autenticado. O token é renovado automaticamente — clique para renovar agora.
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(baseClassName, 'border-border bg-muted/40 text-muted-foreground', className)}
    >
      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      <span className="hidden sm:inline">Verificando sessão...</span>
      <span className="sr-only">Verificando sua sessão</span>
    </span>
  );
}
