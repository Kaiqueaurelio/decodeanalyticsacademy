import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { Wand2 } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { lazy, Suspense } from "react";

const EllaChat = lazy(() => import("./EllaChat").then((module) => ({ default: module.EllaChat })));
import { DEFAULT_ELLA_AVATAR, getEllaAvatarUrl } from "@/lib/ellaAvatar";
import { cn } from "@/lib/utils";

const HIDDEN_ROUTES = ["/", "/login", "/reset-password", "/termos"];

export function EllaSidebar() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<{ prompt: string; contextHint?: string; key: number } | null>(null);

  // Ella contextual (ex.: trecho selecionado no leitor): qualquer tela pode
  // disparar window 'ella:open' com { prompt, contextHint }.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ prompt?: string; contextHint?: string }>).detail || {};
      if (detail.prompt) setPendingPrompt({ prompt: detail.prompt, contextHint: detail.contextHint, key: Date.now() });
      setOpen(true);
    };
    window.addEventListener('ella:open', handler);
    return () => window.removeEventListener('ella:open', handler);
  }, []);

  const [avatarUrl, setAvatarUrl] = useState(() => getEllaAvatarUrl());

  // Atualiza apenas quando o administrador troca o avatar ou outra aba altera o storage.
  useEffect(() => {
    const refreshAvatar = () => setAvatarUrl(getEllaAvatarUrl());
    window.addEventListener('ella-avatar-changed', refreshAvatar);
    window.addEventListener('storage', refreshAvatar);
    return () => {
      window.removeEventListener('ella-avatar-changed', refreshAvatar);
      window.removeEventListener('storage', refreshAvatar);
    };
  }, []);



  // Botão arrastável estável: posição salva, sem animação ligada a scroll/resize.
  // O piscar vinha do listener de resize (barra do Safari) + spring do framer-motion.
  const btnRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{x:number;y:number}|null>(() => {
    try { const v = localStorage.getItem('ella-btn-pos'); return v ? JSON.parse(v) : null; } catch { return null; }
  });
  const dragRef = useRef<{sx:number;sy:number;ox:number;oy:number;moved:boolean}|null>(null);
  const clamp = useCallback((x:number,y:number) => {
    const el = btnRef.current; const w = el?.offsetWidth ?? 56, h = el?.offsetHeight ?? 56;
    return { x: Math.min(Math.max(8,x), Math.max(8, window.innerWidth - w - 8)), y: Math.min(Math.max(8,y), Math.max(8, window.innerHeight - h - 8)) };
  }, []);
  useEffect(() => { // posição salva de outra tela nunca nasce fora: limita ao montar e ao girar/redimensionar, sem animação
    setPos(prev => prev ? clamp(prev.x, prev.y) : prev);
    const onR = () => setPos(prev => prev ? clamp(prev.x, prev.y) : prev);
    window.addEventListener('resize', onR); return () => window.removeEventListener('resize', onR);
  }, [clamp]);
  const onPointerDown = (e: React.PointerEvent) => {
    const el = btnRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current; if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx,dy) < 8) return;
    d.moved = true;
    setPos(clamp(d.ox + dx, d.oy + dy));
  };
  const onPointerUp = () => {
    const d = dragRef.current; dragRef.current = null;
    if (d?.moved) setPos(prev => { if (prev) try { localStorage.setItem('ella-btn-pos', JSON.stringify(prev)); } catch {} return prev; });
  };
  const onClickCapture = (e: React.MouseEvent) => { if (dragRef.current?.moved) { e.preventDefault(); e.stopPropagation(); } };

  if (!user) return null;
  if (HIDDEN_ROUTES.includes(location.pathname)) return null;
  if (location.pathname === "/ella") return null;

  const contextHint = `Usuário está em ${location.pathname}${location.search}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-[100]">
      <Sheet open={open} onOpenChange={setOpen}>
        <div
          ref={btnRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={onClickCapture}
          className={`pointer-events-auto fixed touch-none select-none ${pos ? '' : 'right-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))]'} ${open ? 'hidden' : ''}`}
          style={pos ? { left: pos.x, top: pos.y } : undefined}
        >
          <SheetTrigger asChild>
          <Button
            aria-label="Abrir Ella"
            className={cn(
              "h-11 w-11 sm:h-14 sm:w-14 rounded-full shadow-[0_8px_30px_rgba(168,85,247,0.3)] p-0 overflow-hidden bg-background ",
              "ring-2 ring-primary/60",
              "border-2 border-background"
            )}
            size="icon"
          >
            <Avatar className="h-full w-full pointer-events-none">
              <AvatarImage 
                src={avatarUrl} 
                alt="Ella Ribeiro" 
                className="object-cover"
                onLoadingStatusChange={(status) => {
                  if (status === 'error') {
                    console.warn("Avatar load error, forcing fallback");
                    setAvatarUrl(DEFAULT_ELLA_AVATAR);
                  }
                }}
              />
              <AvatarFallback className="bg-gradient-to-br from-primary to-accent">
                <Wand2 className="h-6 w-6 text-primary-foreground" />
              </AvatarFallback>
            </Avatar>
          </Button>
        </SheetTrigger>
        </div>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col pointer-events-auto">
          <Suspense
            fallback={
              <div className="flex min-h-32 items-center justify-center text-sm text-muted-foreground" role="status">
                Carregando a Ella…
              </div>
            }
          >
            <EllaChat
              key={pendingPrompt?.key || 'ella'}
              contextHint={pendingPrompt?.contextHint || contextHint}
              initialPrompt={pendingPrompt?.prompt}
              compact
              onAfterAction={() => { /* could refetch */ }}
            />
          </Suspense>
        </SheetContent>
      </Sheet>
    </div>
  );
}
