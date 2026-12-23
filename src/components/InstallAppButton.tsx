import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/native-app";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "decode-install-dismissed-at";
const DISMISS_DAYS = 14;

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function recentlyDismissed(): boolean {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * Botão "Instalar app" (PWA).
 * - Chrome/Android: captura o beforeinstallprompt e dispara o convite nativo.
 * - iPhone/iPad: o Safari não tem esse evento, então mostra o caminho
 *   Compartilhar → Adicionar à Tela de Início.
 * - Já instalado (standalone) ou dispensado há pouco: não aparece.
 */
export function InstallAppButton() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Dentro do app nativo (APK/iOS) ou já instalado: nunca convidar.
    if (isNativeApp() || isStandalone() || recentlyDismissed()) return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // iOS nunca dispara beforeinstallprompt: mostra o convite com
    // instruções, com uma respiração para não cair na cara ao abrir.
    let timer: number | undefined;
    if (isIos()) timer = window.setTimeout(() => setVisible(true), 4000);

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // sem localStorage, só esconde nesta sessão
    }
    setVisible(false);
  };

  const install = async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      setDeferred(null);
      if (choice.outcome === "accepted") setVisible(false);
      return;
    }
    if (isIos()) setShowIosHelp(true);
  };

  if (!visible) return null;

  return (
    <>
      <div className="fixed bottom-20 left-4 z-40 flex items-center gap-1 rounded-full border border-border bg-background/95 py-1 pl-1 pr-2 shadow-lg backdrop-blur sm:bottom-6">
        <img
          src="/icon-192.png?v=11"
          alt=""
          width={28}
          height={28}
          className="ml-1 h-7 w-7 rounded-full"
        />
        <Button size="sm" className="rounded-full" onClick={install}>
          <Download className="mr-2 h-4 w-4" />
          Instalar app
        </Button>
        <button
          type="button"
          aria-label="Dispensar instalação"
          className="rounded-full p-1 text-muted-foreground hover:text-foreground"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <Dialog open={showIosHelp} onOpenChange={setShowIosHelp}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Instalar no iPhone</DialogTitle>
            <DialogDescription>
              No iPhone o convite automático não aparece. É rapidinho pelo menu do navegador:
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm">
            <li className="flex items-start gap-3">
              <Share className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                Toque em <strong>Compartilhar</strong> na barra do navegador.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <SquarePlus className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                Escolha <strong>Adicionar à Tela de Início</strong> e confirme em{" "}
                <strong>Adicionar</strong>.
              </span>
            </li>
          </ol>
          <p className="text-sm text-muted-foreground">
            Pronto: a Decode Analytics Academy abre como aplicativo, em tela cheia.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
