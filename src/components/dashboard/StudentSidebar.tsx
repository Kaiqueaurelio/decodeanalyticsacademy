import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLocation, useNavigate } from 'react-router-dom';
import { navigateWithViewTransition } from '@/lib/modernizacao';
import {
  Home,
  BookOpen,
  ClipboardList,
  PenLine,
  FileText,
  Trophy,
  NotebookPen,
  BriefcaseBusiness,
  Newspaper,
  CalendarRange,
  CheckSquare,
  ShieldCheck,
  ChevronsLeft,
  ChevronsRight,
  Search,
  LogOut,
  Target,
  MonitorPlay,
  Library,
  Users,
  Hash,
  Layers,
  GraduationCap,
  Calculator,
  Camera,
  HeartHandshake,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useUserProfile } from '@/hooks/queries/useUserProfile';
import logoOwl from '@/assets/owl-icon.png';
import { PomodoroWidget } from '@/components/gamification/PomodoroWidget';

const menuGroups = [
  {
    label: 'Principal',
    items: [
      { to: '/dashboard', icon: Home, label: 'Início' },
      { to: '/dashboard#minhas-disciplinas', icon: BookOpen, label: 'Disciplinas' },
      { to: '/dashboard#atividades', icon: ClipboardList, label: 'Atividades' },
    ],
  },
  {
    label: 'Estudos',
    items: [
      { to: '/dashboard#apostilas', icon: FileText, label: 'Apostilas' },
      { to: '/exercicios', icon: PenLine, label: 'Exercícios' },
      { to: '/gabaritos', icon: CheckSquare, label: 'Gabaritos' },
      { to: '/simulado', icon: Trophy, label: 'Simulado' },
      { to: '/aulas-em-video', icon: MonitorPlay, label: 'Aulas em vídeo' },
      { to: '/plano-de-estudos', icon: NotebookPen, label: 'Plano de estudos' },
      { to: '/biblioteca', icon: Library, label: 'Biblioteca' },
      { to: '/livros', icon: BookOpen, label: 'Livros' },
      { to: '/flashcards', icon: Layers, label: 'Flashcards' },
      { to: '/cursos', icon: GraduationCap, label: 'Cursos' },
      { to: '/calculadora', icon: Calculator, label: 'Calculadora' },
      { to: '/tira-duvida', icon: Camera, label: 'Tira-dúvida por foto' },
    ],
  },
  {
    label: 'Networking',
    items: [
      { to: '/vagas', icon: BriefcaseBusiness, label: 'Vagas e estágios' },
      { to: '/carreira', icon: Target, label: 'Central de Carreira' },
      { to: '/empregabilidade', icon: BriefcaseBusiness, label: 'Inteligência da Empregabilidade' },
      { to: '/noticias', icon: Newspaper, label: 'News Tech' },
      { to: '/eventos', icon: CalendarRange, label: 'Agenda' },
      { to: '/comunidade', icon: Users, label: 'Comunidade' },
      { to: '/apoio', icon: HeartHandshake, label: 'Apoie o projeto' },
    ],
  },
];

type SidebarContentProps = {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
};

function SidebarIconButton({
  label,
  children,
  onClick,
  active = false,
  collapsed,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  collapsed: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-active={active ? 'true' : undefined}
      className={`group relative flex min-h-10 items-center gap-3 rounded-xl border px-3 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 ${
        collapsed ? 'mx-auto w-11 justify-center px-0' : 'w-full'
      } ${
        active
          ? 'border-primary/30 bg-primary/10 text-foreground shadow-[inset_3px_0_0_hsl(var(--primary))] dark:border-cyan-300/20 dark:bg-cyan-300/[0.11] dark:text-cyan-100 dark:shadow-[inset_3px_0_0_#67e8f9]'
          : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground dark:text-slate-400 dark:hover:border-white/[0.07] dark:hover:bg-white/[0.06] dark:hover:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

export function SidebarContent({ onNavigate, collapsed = false, onToggle }: SidebarContentProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAdmin, signOut, user } = useAuth();
  const [isReviewer, setIsReviewer] = useState(false);
  useEffect(() => {
    if (!user) return;
    supabase.rpc('is_reviewer', { _user_id: user.id }).then(({ data }) => setIsReviewer(data === true));
  }, [user]);
  const { data: profile, isLoading: loadingProfile } = useUserProfile(user?.id);
  const [search, setSearch] = useState('');
  const navRef = useRef<HTMLElement | null>(null);

  // Cada rota remonta a sidebar e zera a rolagem do menu: traz o item
  // ativo para dentro da vista (só dentro do nav, sem rolar a página),
  // senão o hover sobre outro item parece o destaque da página atual.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const item = nav.querySelector<HTMLElement>('[data-active="true"]');
    if (!item) return;
    const top = item.offsetTop - nav.clientHeight / 2 + item.clientHeight / 2;
    nav.scrollTo({ top: Math.max(0, top) });
  }, [location.pathname, location.hash]);

  const isActive = (to: string) => {
    const [path, hash] = to.split('#');
    const current = location.pathname.replace(/\/+$/, '') || '/';
    // Sub-rotas e aliases destacam o item pai (ex.: /exercises/:id ->
    // Exercícios, /reader/:id -> Apostilas, /video/:id -> Aulas em vídeo,
    // /materiais -> Biblioteca, /apoie -> Apoie o projeto).
    const parentOf: Record<string, string> = {
      '/exercises': '/exercicios',
      '/review': '/exercicios',
      '/revisao-prova': '/exercicios',
      '/reader': '/dashboard#apostilas',
      '/apostila': '/dashboard#apostilas',
      '/apostilas': '/dashboard#apostilas',
      '/aula-do-dia': '/dashboard#apostilas',
      '/materia': '/dashboard#minhas-disciplinas',
      '/caderno': '/dashboard#minhas-disciplinas',
      '/video': '/aulas-em-video',
      '/materiais': '/biblioteca',
      '/materials': '/biblioteca',
      '/community': '/comunidade',
      '/jobs': '/vagas',
      '/apoie': '/apoio',
    };
    const prefix = Object.keys(parentOf)
      .sort((a, b) => b.length - a.length)
      .find((key) => current === key || current.startsWith(`${key}/`));
    if (prefix) return to === parentOf[prefix];
    if (current === '/dashboard') {
      const knownHashes = ['#minhas-disciplinas', '#atividades', '#apostilas'];
      if (hash) return location.hash === `#${hash}`;
      // Início: sem hash ou com hash desconhecido; nunca junto das seções.
      return path === '/dashboard' && !knownHashes.includes(location.hash);
    }
    if (hash) return false;
    // Item comum: a própria rota ou qualquer sub-rota dela.
    return current === path || current.startsWith(`${path}/`);
  };

  const handleNav = (to: string) => {
    const [path, hash] = to.split('#');
    navigateWithViewTransition(navigate, to);
    onNavigate?.();
    if (location.pathname === path) {
      // Já estamos na página: o roteador não rola sozinho.
      if (hash) {
        [50, 250, 600].forEach((delay) =>
          window.setTimeout(() => {
            document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, delay),
        );
      } else {
        // Início: volta ao topo mesmo vindo de uma âncora (#atividades etc.).
        window.setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }), 50);
      }
    }
  };

  const visibleGroups = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return menuGroups;

    return menuGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLocaleLowerCase('pt-BR').includes(term)),
      }))
      .filter((group) => group.items.length > 0);
  }, [search]);

  const initials = profile?.full_name?.trim()
    ? profile.full_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
    : 'DA';

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden border-r border-border bg-card text-card-foreground dark:border-white/[0.08] dark:bg-[#08111f] dark:text-slate-100">
      <div className="pointer-events-none absolute inset-0 hidden dark:block bg-[radial-gradient(circle_at_20%_0%,rgba(34,211,238,0.10),transparent_30%),linear-gradient(180deg,rgba(15,23,42,0.96),rgba(3,7,18,1))]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />

      <header className={`relative z-10 border-b border-border dark:border-white/[0.08] ${collapsed ? 'px-3 py-4' : 'px-4 py-4'}`}>
        <div className={collapsed ? 'flex flex-col items-center gap-3' : 'flex items-center gap-3'}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-200/20 bg-cyan-300/[0.08] shadow-[0_8px_24px_rgba(34,211,238,0.08)]">
            <img src={logoOwl} alt="Decode Analytics Academy" width="28" height="28" decoding="async" className="h-7 w-7 object-contain brightness-110" />
          </div>

          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold tracking-[0.04em] text-foreground dark:text-white">Decode Academy</p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-primary dark:text-cyan-300/60">Área do aluno</p>
            </div>
          )}

          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? 'Expandir menu de navegação' : 'Recolher menu de navegação'}
              aria-pressed={collapsed}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-slate-400 dark:hover:border-cyan-300/30 dark:hover:bg-cyan-300/[0.10] dark:hover:text-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 ${collapsed ? '' : 'ml-auto'}`}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          )}
        </div>
      </header>

      {!collapsed && (
        <div className="relative z-10 px-3 pb-2 pt-3">
          <label className="sr-only" htmlFor="student-sidebar-search">Buscar no menu</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-slate-500" />
            <input
              id="student-sidebar-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              type="search"
              placeholder="Buscar no menu"
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20 dark:border-white/[0.08] dark:bg-white/[0.045] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-300/40 dark:focus:bg-white/[0.07] dark:focus:ring-cyan-300/10"
            />
          </div>
        </div>
      )}

      <nav ref={navRef} aria-label="Navegação principal" className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,.25)_transparent]">
        {visibleGroups.length > 0 ? (
          visibleGroups.map((group) => (
            <section key={group.label} className="mb-6 last:mb-0">
              {!collapsed && (
                <div className="mb-2 flex items-center gap-2 px-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground dark:text-slate-500">{group.label}</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-border dark:from-white/[0.10] to-transparent" />
                </div>
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(item.to);
                  const Icon = item.icon;
                  return (
                    <SidebarIconButton
                      key={item.to}
                      label={item.label}
                      collapsed={collapsed}
                      active={active}
                      onClick={() => handleNav(item.to)}
                    >
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-primary dark:text-cyan-200' : 'text-muted-foreground group-hover:text-foreground dark:text-slate-500 dark:group-hover:text-slate-200'}`} />
                      <span className={collapsed ? 'sr-only' : 'truncate text-sm font-medium'}>{item.label}</span>
                      {!collapsed && item.to.includes('#') && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground" title="Seção nesta página">
                          <Hash className="h-2.5 w-2.5" /> nesta página
                        </span>
                      )}
                      {active && (
                        <span
                          aria-hidden="true"
                          className={`${collapsed ? 'absolute right-1.5 top-1.5' : 'ml-auto'} h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_10px_rgba(103,232,249,.9)]`}
                        />
                      )}
                    </SidebarIconButton>
                  );
                })}
              </div>
            </section>
          ))
        ) : (
          <p className="px-2 py-8 text-center text-xs text-muted-foreground dark:text-slate-500">Nenhum item encontrado.</p>
        )}

        {(isAdmin || isReviewer) && (
          <section className="mt-6 border-t border-border dark:border-white/[0.08] pt-4">
            {isAdmin ? (
              <SidebarIconButton label="Entrar na Administração" collapsed={collapsed} active={location.pathname === '/admin' || location.pathname.startsWith('/admin/')} onClick={() => handleNav('/admin')}>
                <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-violet-600 dark:text-violet-300" />
                <span className={collapsed ? 'sr-only' : 'truncate text-sm font-medium text-violet-800 dark:text-violet-100'}>Entrar na Administração</span>
              </SidebarIconButton>
            ) : (
              <SidebarIconButton label="Revisão de apostilas" collapsed={collapsed} active={location.pathname === '/revisao' || location.pathname.startsWith('/revisao/')} onClick={() => handleNav('/revisao')}>
                <CheckSquare className="h-[18px] w-[18px] shrink-0 text-violet-600 dark:text-violet-300" />
                <span className={collapsed ? 'sr-only' : 'truncate text-sm font-medium text-violet-800 dark:text-violet-100'}>Revisão de apostilas</span>
              </SidebarIconButton>
            )}
          </section>
        )}
      </nav>

      <div className="relative z-10 border-t border-border bg-muted/40 dark:border-white/[0.08] dark:bg-slate-950/30">
        <PomodoroWidget collapsed={collapsed} />

        <div className={`border-t border-border dark:border-white/[0.06] p-3 ${collapsed ? 'flex justify-center' : ''}`}>
          <div className={`flex min-w-0 items-center gap-3 rounded-xl border border-border bg-background dark:border-white/[0.08] dark:bg-white/[0.045] p-2 ${collapsed ? 'flex-col justify-center' : ''}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-200/20 bg-cyan-300/[0.10] text-xs font-bold text-primary dark:text-cyan-100">{initials}</div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground dark:text-white">{loadingProfile ? 'Carregando…' : profile?.full_name || user?.email || 'Aluno'}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground dark:text-slate-500">
                  Área do aluno
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => signOut()}
              aria-label="Sair da conta"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground dark:text-slate-500 transition-colors hover:bg-red-400/10 hover:text-destructive dark:hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300/60"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudentSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      aria-label="Navegação principal"
      data-sidebar-collapsed={collapsed}
      className={`fixed inset-y-0 left-0 z-30 hidden overflow-visible transition-[width] duration-300 ease-out lg:flex ${collapsed ? 'w-[84px]' : 'w-[264px]'}`}
    >
      <SidebarContent collapsed={collapsed} onToggle={onToggle} />
    </aside>
  );
}
