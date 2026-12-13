import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Home, BookOpen } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { filterAdminNav, type AdminTabId } from '@/config/adminNav';
import { Badge } from '@/components/ui/badge';

export type AdminNavCounts = Partial<Record<'apostilas' | 'exercises' | 'materials' | 'users' | 'securityAlerts', number>>;

interface AdminNavPanelProps {
  tab: AdminTabId;
  onSelect: (tab: AdminTabId) => void;
  counts: AdminNavCounts;
  /** Conteúdo extra exibido ao final da lista (ex.: atalho para a biblioteca). */
  footerSlot?: React.ReactNode;
  autoFocusSearch?: boolean;
  collapsed?: boolean;
}

/**
 * Lista de navegação do admin, agrupada por área e com busca.
 * Usada tanto na sidebar (desktop) quanto no menu deslizante (celular),
 * garantindo a mesma organização nos dois formatos.
 */
/**
 * Abas internas sem item próprio no menu destacam a seção mãe, em vez de
 * deixar o menu sem nenhum item ativo (ex.: aba "apostilas" -> "Apostilas").
 */
const TAB_ALIASES: Record<string, AdminTabId> = {
  apostilas: 'cc-apostilas',
  'enem-apostilas': 'cc-apostilas',
  edit: 'cc-apostilas',
  review: 'cc-apostilas',
  'apostila-history': 'cc-apostilas',
  'health-dashboard': 'apostila-validation',
  'cloning-dashboard': 'apostila-validation',
  'ads-chat': 'ads',
};

export function AdminNavPanel({ tab, onSelect, counts, footerSlot, autoFocusSearch, collapsed = false }: AdminNavPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  // Rotas /admin/* fora da página principal também têm seção correspondente.
  const routeTab: AdminTabId | 'biblioteca' | null =
    location.pathname === '/admin/biblioteca' ? 'biblioteca'
    : location.pathname === '/admin/alunos' ? 'users'
    : location.pathname === '/admin/conteudo' || location.pathname.startsWith('/admin/apostilas/') ? 'cc-apostilas'
    : null;
  const activeTab = routeTab ?? TAB_ALIASES[tab] ?? tab;
  const [query, setQuery] = useState('');
  const groups = useMemo(() => filterAdminNav(query), [query]);

  // A busca do menu não persiste entre seções: ao trocar de aba (por aqui ou
  // por outro caminho), o termo some e a lista volta completa.
  const previousTab = useRef(tab);
  useEffect(() => {
    if (previousTab.current !== tab) {
      previousTab.current = tab;
      setQuery('');
    }
  }, [tab]);

  const handleSelect = (id: AdminTabId) => {
    setQuery('');
    onSelect(id);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!collapsed && <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus={autoFocusSearch}
            placeholder="Buscar seção..."
            aria-label="Buscar seção do painel"
            className="h-10 bg-muted/50 pl-9 pr-9 text-sm"
          />
          {query && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Limpar busca"
              className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
              onClick={() => setQuery('')}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>}

      <ScrollArea className="min-h-0 flex-1">
        <nav className={`space-y-5 pb-4 ${collapsed ? 'px-2 pt-3' : 'px-3'}`} aria-label="Seções do painel administrativo">
          {groups.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              Nenhuma seção encontrada.
            </p>
          )}
          {groups.map(group => (
            <div key={group.id} className="space-y-1">
              <p className={collapsed ? 'sr-only' : 'px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'}>
                {group.label}
              </p>
              {group.items.map(item => {
                const active = activeTab === item.id;
                const count = item.countKey ? counts[item.countKey] : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={collapsed ? item.label : `${item.label} — ${item.desc}`}
                    aria-label={collapsed ? item.label : undefined}
                    className={`group relative flex w-full items-center rounded-lg py-2 text-left transition-all duration-200 ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'} ${
                      active
                        ? 'bg-gradient-to-r from-primary/15 to-accent/5 text-primary ring-1 ring-primary/20 shadow-sm'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    }`}
                  >
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-all ${
                      active 
                        ? 'bg-primary border-primary shadow-lg shadow-primary/30' 
                        : 'bg-background border-border group-hover:border-muted-foreground/30'
                    }`}>
                      <item.icon className={`h-4.5 w-4.5 shrink-0 ${active ? 'text-primary-foreground' : 'text-muted-foreground group-hover:text-foreground'}`} />
                    </div>
                    {!collapsed && <span className="min-w-0 flex-1 py-0.5">
                      <span className={`block truncate text-sm font-bold tracking-tight ${active ? 'text-primary' : 'text-foreground/90'}`}>
                        {item.label}
                      </span>
                    </span>}
                    {active && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-primary" />
                    )}
                    {!collapsed && count !== undefined && count > 0 && (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black tracking-tighter ${
                        active ? 'bg-primary/20 text-primary ring-1 ring-primary/30' : 'bg-muted text-muted-foreground'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="pt-2 pb-1 space-y-4">
            <div className="space-y-1">
              <p className={collapsed ? 'sr-only' : 'px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'}>Acervos</p>
              <button
                type="button"
                onClick={() => navigate('/admin/biblioteca')}
                title={collapsed ? 'Biblioteca de Livros' : undefined}
                aria-label={collapsed ? 'Biblioteca de Livros' : undefined}
                aria-current={activeTab === 'biblioteca' ? 'page' : undefined}
                className={`w-full flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors border ${activeTab === 'biblioteca' ? 'bg-primary/15 text-primary border-primary/40 ring-1 ring-primary/20 shadow-sm' : 'bg-primary/5 text-primary hover:bg-primary/10 border-primary/20'} ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'}`}
              >
                <BookOpen className="h-4 w-4 shrink-0 text-primary" />
                {!collapsed && <>
                  <span className="flex-1 text-left">Biblioteca de Livros</span>
                  <Badge variant="secondary" className="text-[9px] h-4 px-1.5">PDF/EPUB</Badge>
                </>}
              </button>
            </div>
            
            <div className="pt-2 border-t border-border/50">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                title={collapsed ? 'Voltar para a Área do Aluno' : undefined}
                aria-label={collapsed ? 'Voltar para a Área do Aluno' : undefined}
                className={`flex w-full items-center rounded-xl py-3 text-left text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground ${collapsed ? 'justify-center px-2' : 'gap-4 px-4'}`}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-background border-border">
                  <Home className="h-4.5 w-4.5" />
                </div>
                {!collapsed && <span className="min-w-0 flex-1 py-0.5">
                  <span className="block truncate text-sm font-bold tracking-tight">
                    Sair do Painel
                  </span>
                  <span className="block truncate text-[10px] font-medium text-muted-foreground/80 mt-0.5">
                    Voltar para a Área do Aluno
                  </span>
                </span>}
              </button>
            </div>
          </div>
          {!collapsed && footerSlot}
        </nav>
      </ScrollArea>
    </div>
  );
}
