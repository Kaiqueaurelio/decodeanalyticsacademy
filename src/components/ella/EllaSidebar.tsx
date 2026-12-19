import { useState, useRef, useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { Wand2 } from "lucide-react";
import { motion, useAnimationControls } from "framer-motion";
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
  const containerRef = useRef<HTMLDivElement>(null);
  const controls = useAnimationControls();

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

  useEffect(() => {
    const handleResize = () => {
      // Forçar re-alinhamento ao viewport em caso de redimensionamento ou rotação
      controls.start({ x: 0, y: 0, transition: { type: "spring", stiffness: 300, damping: 30 } });
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [controls]);

  if (!user) return null;
  if (HIDDEN_ROUTES.includes(location.pathname)) return null;
  if (location.pathname === "/ella") return null;

  const contextHint = `Usuário está em ${location.pathname}${location.search}`;

  return (
    <div ref={containerRef} className="fixed inset-0 pointer-events-none z-[100]">
      <Sheet open={open} onOpenChange={setOpen}>
        <motion.div
          drag
          animate={controls}
          dragConstraints={containerRef}
          dragElastic={0.1}
          dragMomentum={false}
          className={`fixed pointer-events-auto right-4 bottom-20 sm:bottom-28 md:bottom-6 touch-none ${open ? 'hidden' : ''}`}
          whileDrag={{ scale: 1.1 }}
          tabIndex={0}
          role="button"
          aria-label="Ella AI Assistant"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              setOpen(true);
            }
          }}
        >
          <SheetTrigger asChild>
          <Button
            aria-label="Abrir Ella"
            className={cn(
              "h-11 w-11 sm:h-14 sm:w-14 rounded-full shadow-[0_8px_30px_rgba(168,85,247,0.3)] p-0 overflow-hidden bg-background cursor-grab active:cursor-grabbing",
              "ring-2 ring-primary/60 hover:scale-110 transition-all duration-300 active:scale-95",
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
        </motion.div>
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
