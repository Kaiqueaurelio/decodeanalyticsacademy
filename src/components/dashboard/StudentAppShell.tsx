import { ReactNode, useEffect, useState } from 'react';
import { StudentSidebar } from './StudentSidebar';
import { DashboardTopbar } from './DashboardTopbar';

interface StudentAppShellProps {
  children: ReactNode;
}

/**
 * Shell visual das áreas autenticadas do aluno.
 * Mantém sidebar, topbar, fundo e espaçamento iguais em todas as abas.
 */
export function StudentAppShell({ children }: StudentAppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('decode_sidebar_collapsed') === 'true';
  });

  useEffect(() => {
    window.localStorage.setItem('decode_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <StudentSidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((previous) => !previous)}
      />
      <div
        className={`flex min-h-dvh flex-col transition-[padding] duration-300 ease-out ${
          sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[264px]'
        }`}
      >
        <DashboardTopbar />
        <main className="min-w-0 flex-1 bg-background/95 px-2 pt-4 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] min-[400px]:px-3 sm:px-5 sm:pt-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full min-w-0 max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default StudentAppShell;
