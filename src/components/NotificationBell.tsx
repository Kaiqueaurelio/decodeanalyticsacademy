// Sino de notificações in-app (visível em qualquer lugar do header).
import { useNavigate } from "react-router-dom";
import { Bell, Check, Trash2, ExternalLink, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotifications } from "@/hooks/useNotifications";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { enablePushNotifications, isPushEnabled, pushSupported } from "@/lib/push";
import {
  localRemindersEnabled,
  notificationPermission,
  requestLocalReminders,
  setLocalRemindersEnabled,
} from "@/lib/pwa-live";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const PUSH_HINT_DISMISSED_KEY = 'decode_push_hint_dismissed';

export function NotificationBell() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items, unreadCount, markAsRead, markAllAsRead, remove } =
    useNotifications();
  const [pushOn, setPushOn] = useState(false);
  const [remindersOn, setRemindersOn] = useState(false);
  const [pushHintDismissed, setPushHintDismissed] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem(PUSH_HINT_DISMISSED_KEY) === '1',
  );

  useEffect(() => {
    isPushEnabled().then(setPushOn);
  }, []);

  useEffect(() => {
    if (user) setRemindersOn(localRemindersEnabled(user.id) && notificationPermission() === 'granted');
  }, [user]);

  if (!user) return null;

  const handleEnablePush = async () => {
    const ok = await enablePushNotifications(user.id);
    if (ok) {
      setPushOn(true);
      toast.success("Notificações ativadas");
    } else {
      toast.error("Permissão de notificação negada");
    }
  };

  const handleToggleReminders = async () => {
    if (!user) return;
    if (notificationPermission() === 'unsupported') {
      toast.error("Este navegador não libera lembretes. Instale a Academy na tela inicial e tente de novo.");
      return;
    }
    if (remindersOn) {
      setLocalRemindersEnabled(user.id, false);
      setRemindersOn(false);
      toast.success("Lembretes de revisão desligados");
      return;
    }
    const ok = await requestLocalReminders(user.id);
    setRemindersOn(ok);
    if (ok) toast.success("Lembretes ativados: revisão vencendo e fechamento da liga");
    else toast.error("Permissão de notificação negada. Você pode liberar nas configurações do navegador.");
  };

  const dismissPushHint = () => {
    try { window.localStorage.setItem(PUSH_HINT_DISMISSED_KEY, '1'); } catch { /* best-effort: falha aqui não deve interromper o fluxo */ }
    setPushHintDismissed(true);
  };

  const handleClick = async (n: typeof items[0]) => {
    if (!n.read) await markAsRead(n.id);
    if (n.link) navigate(n.link);
  };

  const badge = unreadCount > 9 ? "9+" : String(unreadCount);
  const showPushHint = unreadCount === 0 && pushSupported() && !pushOn && !pushHintDismissed;

  return (
    <Popover onOpenChange={(open) => { if (open && showPushHint) dismissPushHint(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-11 w-11 shrink-0 rounded-md" aria-label="Notificações">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-[9px] font-mono font-bold text-primary-foreground flex items-center justify-center leading-none">
              {badge}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(20rem,calc(100vw-1rem))] max-h-[calc(100dvh-1rem)] overflow-y-auto p-0 bg-card border-border"
        sideOffset={8}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-3 py-2 border-b border-border bg-card">
          <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Notificações
          </span>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[10px]"
              onClick={markAllAsRead}
            >
              <Check className="h-3 w-3 mr-1" />
              Marcar todas
            </Button>
          )}
        </div>

        {/* Controle sempre visível: sem suporte a Notification (ex.: Safari
            sem o app instalado) ele explica em vez de sumir do painel. */}
        <button
            onClick={handleToggleReminders}
            aria-pressed={remindersOn}
            className="w-full flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs text-left bg-primary/5 hover:bg-primary/10 border-b border-border transition-colors"
          >
            <BellRing className="h-3.5 w-3.5 text-primary" />
            <span className="text-primary font-medium">
              {remindersOn
                ? 'Lembretes de revisão ativados — toque para desligar'
                : notificationPermission() === 'unsupported'
                  ? 'Lembrar de revisão vencendo e da liga (instale o app para ativar)'
                  : 'Lembrar de revisão vencendo e da liga'}
            </span>
        </button>

        {pushSupported() && !pushOn && (
          <button
            onClick={handleEnablePush}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left bg-primary/5 hover:bg-primary/10 border-b border-border transition-colors"
          >
            <BellRing className="h-3.5 w-3.5 text-primary" />
            <span className="text-primary font-medium">
              Ativar notificações push
            </span>
          </button>
        )}

        <ScrollArea className="max-h-96">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Nenhuma notificação ainda
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`group px-3 py-2.5 hover:bg-muted/40 transition-colors ${
                    !n.read ? "bg-primary/5" : ""
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      onClick={() => handleClick(n)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {!n.read && (
                          <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                        )}
                        <p className="text-xs font-medium text-foreground truncate">
                          {n.title}
                        </p>
                      </div>
                      {n.body && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                          {n.body}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground/70 mt-1 font-mono">
                        {formatDistanceToNow(new Date(n.created_at), {
                          locale: ptBR,
                          addSuffix: true,
                        })}
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {n.link && (
                        <ExternalLink className="h-3 w-3 text-muted-foreground" />
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        aria-label="Excluir notificação"
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(n.id);
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
