import { Search, ChevronDown, Menu, ShieldCheck, PenTool, Users, Layout } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';

import { NotificationBell } from '@/components/NotificationBell';
import { AuthStatusIndicator } from '@/components/AuthStatusIndicator';
import { Button } from '@/components/ui/button';
import { Sun, Moon } from 'lucide-react';
import { useUserProfile } from '@/hooks/queries/useUserProfile';
import { supabase } from '@/integrations/supabase/client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSidebar } from '@/hooks/useSidebar';
import { useApostilasList } from '@/hooks/queries/useDashboardData';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { SidebarContent } from './StudentSidebar';
import logoOwl from '@/assets/owl-icon.png';

export function DashboardTopbar({ hideSearchOnMobile = false }: { hideSearchOnMobile?: boolean }) {
  const navigate = useNavigate();
  const { user, signOut, isAdmin: authIsAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { data: profile, isLoading: loadingProfile } = useUserProfile(user?.id);
  const isAdmin = authIsAdmin;

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLFormElement>(null);
  const location = useLocation();
  const { isOpen: navOpen, setOpen: setNavOpen } = useSidebar();
  const { data: apostilas = [] } = useApostilasList();

  // Fecha o menu móvel ao trocar de rota.
  useEffect(() => { setNavOpen(false); }, [location.pathname, setNavOpen]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const [sectionResults, setSectionResults] = useState<{ id: string; apostila_id: string; title: string }[]>([]);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 3) { setSectionResults([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('apostila_pages')
        .select('id, apostila_id, title')
        .or(`title.ilike.%${term.replace(/[%_]/g, '')}%,content.ilike.%${term.replace(/[%_]/g, '')}%`)
        .limit(5);
      if (!cancelled) setSectionResults(data || []);
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query]);

  const results = useMemo(() => {
    const normalize = (value: string | null | undefined) =>
      (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const term = normalize(query.trim());
    if (!term) return [];
    return apostilas
      .filter((a: any) => normalize(a.title).includes(term) || normalize(a.category).includes(term))
      .slice(0, 8);
  }, [apostilas, query]);

  // Enter não abre o primeiro resultado: só mostra a lista para a pessoa escolher.
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) setSearchOpen(true);
  };

  const openResult = (id: string) => {
    setSearchOpen(false);
    setQuery('');
    navigate(`/reader/${id}`);
  };

  const initials = (profile?.full_name || user?.email || 'A').slice(0, 2).toUpperCase();
  const roleLabel = isAdmin ? 'Administrador' : 'Aluno';

  return (
    <header className="sticky top-0 z-30 bg-background/95 border-b border-border shadow-none">
      <div className="flex min-w-0 items-center gap-2 overflow-x-clip px-3 sm:px-6 lg:px-8 h-16">
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-xl lg:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label="Abrir menu de navegação"
              aria-haspopup="dialog"
              aria-expanded={navOpen}
            >
              <Menu strokeWidth={2.5} className="h-[18px] w-[18px]" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-label="Menu de navegação"
            className="w-[min(90vw,320px)] sm:w-[320px] max-w-none p-0 border-r border-border flex h-dvh flex-col overflow-hidden"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Menu de navegação</SheetTitle>
              <SheetDescription>Use Tab para navegar e Esc para fechar.</SheetDescription>
            </SheetHeader>
            <SidebarContent onNavigate={() => setNavOpen(false)} />
          </SheetContent>
        </Sheet>

        <Button
          variant="ghost"
          onClick={() => navigate('/dashboard')}
          className="h-11 min-w-0 shrink-0 gap-2 px-1.5 sm:px-2"
          aria-label="Decode Analytics Academy — ir para o início"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card ring-1 ring-primary/35">
            <img src={logoOwl} alt="" className="h-7 w-7 object-contain" width="28" height="28" />
          </span>
          <span className="hidden max-w-[150px] text-left leading-tight xl:block">
            <span className="block truncate text-[11px] font-extrabold text-foreground">DECODE ANALYTICS</span>
            <span className="block text-[9px] font-semibold text-muted-foreground">ACADEMY</span>
          </span>
        </Button>

        {isAdmin && (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/admin')}
              className="hidden min-[1400px]:flex h-9 px-3 gap-2 border-accent/40 text-accent hover:bg-accent/10 hover:border-accent font-bold text-xs rounded-xl shadow-sm shadow-accent/5"
            >
              <ShieldCheck strokeWidth={2.5} className="h-4 w-4" />
              <span>Painel Admin</span>
            </Button>
            
            <div className="hidden min-[1500px]:flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border/40">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/admin', { state: { tab: 'apostilas' } })}
                className="h-8 px-2.5 gap-1.5 text-[11px] font-bold hover:bg-background"
                title="Gerenciar Apostilas"
              >
                <Layout className="h-3.5 w-3.5" />
                <span>Conteúdo</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/admin', { state: { tab: 'users' } })}
                className="h-8 px-2.5 gap-1.5 text-[11px] font-bold hover:bg-background"
                title="Gerenciar Alunos"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Alunos</span>
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/admin')}
              className="min-[1400px]:hidden h-9 w-9 p-0 border-accent/50 text-accent hover:bg-accent/10 rounded-xl"
              aria-label="Painel Admin"
            >
              <ShieldCheck strokeWidth={2.5} className="h-[18px] w-[18px]" />
            </Button>
          </div>
        )}

        <form ref={searchRef} onSubmit={submit} className={`min-w-0 flex-1 basis-0 max-w-2xl relative ${hideSearchOnMobile ? 'hidden md:block' : ''}`}>
          <Search strokeWidth={2.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[16px] w-[16px] text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
            onFocus={() => { if (query.trim()) setSearchOpen(true); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearchOpen(false); }}
            placeholder="Buscar por título de apostila ou disciplina"
            aria-label="Buscar por título de apostila ou disciplina"
            aria-expanded={searchOpen && query.trim().length > 0}
            className="w-full h-10 md:h-11 pl-10 pr-3 md:pr-4 rounded-xl md:rounded-2xl bg-card/60 border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 focus:bg-card transition-all"
          />
          {searchOpen && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-lg">
              {(results.length > 0 || sectionResults.length > 0) ? (
                <ul className="max-h-80 overflow-y-auto py-1">
                  {results.map((a: any) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => openResult(a.id)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 truncate">{a.title}</span>
                        {a.category && <span className="shrink-0 text-[11px] text-muted-foreground">{a.category}</span>}
                      </button>
                    </li>
                  ))}
                  {sectionResults.map((sec) => (
                    <li key={sec.id}>
                      <button
                        type="button"
                        onClick={() => { setSearchOpen(false); setQuery(''); navigate(`/reader/${sec.apostila_id}?lesson=page:${sec.id}`); }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 truncate">{sec.title}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">seção da apostila</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-3 py-3 text-sm text-muted-foreground">
                  <p>Nenhum resultado para “{query.trim()}”. A busca cobre títulos e seções das apostilas; confira a grafia ou tente outra palavra.</p>
                  <button
                    type="button"
                    onClick={() => { setQuery(''); setSearchOpen(false); }}
                    className="mt-2 font-medium text-primary hover:underline"
                  >
                    Limpar busca
                  </button>
                </div>
              )}
            </div>
          )}
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Button variant="ghost" size="icon" onClick={toggleTheme} className="h-9 w-9 rounded-xl" aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'} title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}>
            {theme === 'dark' ? <Sun strokeWidth={2.5} className="h-[16px] w-[16px]" /> : <Moon strokeWidth={2.5} className="h-[16px] w-[16px]" />}
          </Button>

          {user && <AuthStatusIndicator />}
          {user && <NotificationBell />}

          <button
            onClick={() => navigate('/profile')}
            className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 pl-1 pr-1.5 sm:pr-3 py-1 rounded-2xl bg-card/60 border border-border hover:border-primary/50 transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center text-primary-foreground font-bold text-xs">
              {initials}
            </div>
            <div className="hidden min-[1400px]:block leading-tight text-left">
              <div className="text-xs font-bold truncate max-w-[120px]">
                {loadingProfile ? 'Carregando…' : profile?.full_name || 'Aluno'}
              </div>
              <div className={`text-[10px] ${isAdmin ? 'text-accent font-semibold' : 'text-muted-foreground'}`}>{roleLabel}</div>
            </div>
            <ChevronDown className="hidden min-[1400px]:block h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={signOut}
            className="hidden md:inline-flex h-9 text-xs text-muted-foreground"
          >
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}
