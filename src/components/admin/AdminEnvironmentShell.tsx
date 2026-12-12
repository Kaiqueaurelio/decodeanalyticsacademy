import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Ambiente administrativo separado da área do aluno.
 *
 * A faixa fica visível em todas as rotas /admin para deixar claro onde a
 * pessoa está. Sair daqui volta para a experiência comum do aluno, sem
 * botões ou atalhos administrativos misturados nas telas de estudo.
 */
export function AdminEnvironmentShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground" data-environment="administration">
      <div className="z-40 flex min-h-12 shrink-0 items-center gap-3 border-b border-violet-900 bg-violet-950 px-3 py-2 text-white sm:px-5">
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">Administração</p>
          <p className="hidden truncate text-xs text-violet-200 sm:block">
            Ambiente separado da área do aluno
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-9 shrink-0 gap-2 bg-white text-violet-950 hover:bg-violet-100"
          onClick={() => navigate('/dashboard')}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sair da Administração</span>
          <span className="sm:hidden">Sair</span>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [&>*]:!h-full [&>*]:!min-h-full">
        {children}
      </div>
    </div>
  );
}
